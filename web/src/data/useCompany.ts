import { useCallback, useEffect, useState } from 'react'
import { useSession } from '../auth/session'
import type { Viewer } from '../auth/viewer'
import type { FoodItem, Range } from '../food/catalog'
import { findFoodIn } from '../food/catalog'
import { listStorage, type StorageRecord } from '../food/storage'
import { useFoodTypes } from '../food/types'
import { listLocations, type LocationRecord } from '../locations/locations'
import { listAlerts, listReadings, type AlertRecord, type ReadingRecord } from '../readings/readings'
import { listTeam, type TeamMember } from '../team/team'

const REFRESH_MS = 10_000

type Loaded = {
  places: LocationRecord[]
  records: StorageRecord[]
  readings: ReadingRecord[]
  alerts: AlertRecord[]
}

const NOTHING: Loaded = { places: [], records: [], readings: [], alerts: [] }

/** What this person may see, kept fresh while the page is open. */
export function useCompany({ people: wantsPeople = false }: { people?: boolean } = {}) {
  const { user } = useSession()
  const foods = useFoodTypes(user?.companyId)
  const [data, setData] = useState<Loaded>(NOTHING)
  const [people, setPeople] = useState<TeamMember[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  const load = useCallback(async (): Promise<Loaded | null> => {
    if (!user?.companyId) {
      return null
    }
    const viewer: Viewer = { role: user.role, locationIds: user.locationIds }
    const mine = (id: string) => viewer.role === 'owner' || viewer.locationIds.includes(id)
    const [places, records, readings, alerts] = await Promise.all([
      listLocations(user.companyId, viewer),
      listStorage(user.companyId, viewer),
      listReadings(user.companyId, viewer),
      listAlerts(user.companyId, viewer),
    ])
    return {
      places: places.filter((place) => mine(place.id)),
      records: records.filter((record) => mine(record.locationId)),
      readings: readings.filter((reading) => mine(reading.locationId)),
      alerts: alerts.filter((alert) => mine(alert.locationId)),
    }
  }, [user])

  const refresh = useCallback(async () => {
    try {
      const next = await load()
      if (next) {
        setData(next)
        setError('')
      }
    } catch {
      setError('Cannot reach the database. Check the connection, then try again.')
    }
  }, [load])

  useEffect(() => {
    let stop = false
    const run = async () => {
      try {
        const next = await load()
        if (!stop && next) {
          setData(next)
          setError('')
        }
      } catch {
        if (!stop) {
          setError('Cannot reach the database. Check the connection, then try again.')
        }
      } finally {
        if (!stop) {
          setLoading(false)
        }
      }
    }
    void run()
    const timer = setInterval(() => {
      if (!document.hidden) {
        void run()
      }
    }, REFRESH_MS)
    return () => {
      stop = true
      clearInterval(timer)
    }
  }, [load])

  useEffect(() => {
    if (!wantsPeople || !user?.companyId || user.role !== 'owner') {
      return
    }
    let stop = false
    void listTeam(user.companyId)
      .then((team) => {
        if (!stop) {
          setPeople(team)
        }
      })
      .catch(() => undefined)
    return () => {
      stop = true
    }
  }, [wantsPeople, user])

  return { user, foods, people, error, loading, refresh, ...data }
}

function overlap(ranges: Range[]): Range | undefined {
  if (ranges.length === 0) {
    return undefined
  }
  const shared = {
    tempMin: Math.max(...ranges.map((range) => range.tempMin)),
    tempMax: Math.min(...ranges.map((range) => range.tempMax)),
    humidityMin: Math.max(...ranges.map((range) => range.humidityMin)),
    humidityMax: Math.min(...ranges.map((range) => range.humidityMax)),
  }
  return shared.tempMin <= shared.tempMax && shared.humidityMin <= shared.humidityMax ? shared : ranges[0]
}

/** The band that keeps every food in one place inside its range. */
export function rangesAt(
  locationId: string,
  records: StorageRecord[],
  foods: FoodItem[],
): { saved?: Range; safe?: Range } {
  const here = records.filter((record) => record.locationId === locationId)
  return {
    saved: overlap(here.map((record) => record.confirmedRange)),
    safe: overlap(
      here.flatMap((record) => {
        const food = findFoodIn(foods, record.foodKey)
        return food ? [food.safe] : []
      }),
    ),
  }
}

export function foodsAt(locationId: string, records: StorageRecord[], foods: FoodItem[]): string {
  return records
    .filter((record) => record.locationId === locationId)
    .map((record) => `${findFoodIn(foods, record.foodKey)?.name ?? 'Food'}, ${record.quantity} kg`)
    .join('; ')
}
