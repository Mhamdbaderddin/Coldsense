import { readFileSync } from 'node:fs'
import { describe, it, afterAll } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore'

const companyId = 'rules-co'
const driverId = 'rules-driver'
const truckA = 'rules-truck-a'
const truckB = 'rules-truck-b'

describe('driver places', () => {
  let testEnv: RulesTestEnvironment

  it('cannot read another truck', async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'demo-coldsense',
      firestore: {
        host: '127.0.0.1',
        port: 8080,
        rules: readFileSync(new URL('../../firestore.rules', import.meta.url), 'utf8'),
      },
    })

    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await setDoc(doc(db, 'companies', companyId), {
        name: 'Rules Co',
        ownerUid: 'rules-owner',
        createdAt: new Date(),
      })
      await setDoc(doc(db, 'locations', truckA), {
        companyId,
        name: 'Truck A',
        type: 'truck',
        latitude: 34.4,
        longitude: 35.8,
        createdAt: new Date(),
      })
      await setDoc(doc(db, 'locations', truckB), {
        companyId,
        name: 'Truck B',
        type: 'truck',
        latitude: 34.5,
        longitude: 35.9,
        createdAt: new Date(),
      })
      await setDoc(doc(db, 'users', 'rules-owner'), {
        companyId,
        companyName: 'Rules Co',
        role: 'owner',
        name: 'Rules Owner',
        email: 'rules-owner@coldsense.test',
      })
      await setDoc(doc(db, 'users', driverId), {
        companyId,
        companyName: 'Rules Co',
        role: 'driver',
        name: 'Rules Driver',
        email: 'rules-driver@coldsense.test',
        locationIds: [truckA],
      })
      await setDoc(doc(db, 'users', 'rules-staff'), {
        companyId,
        companyName: 'Rules Co',
        role: 'warehouseStaff',
        name: 'Rules Staff',
        email: 'rules-staff@coldsense.test',
        locationIds: [truckA],
      })
      await setDoc(doc(db, 'companies', 'rules-other-co'), {
        name: 'Other Co',
        ownerUid: 'rules-other',
        createdAt: new Date(),
      })
      await setDoc(doc(db, 'users', 'rules-other'), {
        companyId: 'rules-other-co',
        companyName: 'Other Co',
        role: 'owner',
        name: 'Other Owner',
        email: 'rules-other@coldsense.test',
        locationIds: [],
      })
      await setDoc(doc(db, 'readings', 'rules-reading'), {
        companyId,
        locationId: truckA,
        temperature: 2,
        humidity: 85,
        light: 10,
        outcome: 'ok',
        source: 'practice',
        createdAt: new Date(),
      })
    })

    const driver = testEnv.authenticatedContext(driverId).firestore()
    await assertSucceeds(getDoc(doc(driver, 'locations', truckA)))
    await assertFails(getDoc(doc(driver, 'locations', truckB)))
    await assertFails(updateDoc(doc(driver, 'readings', 'rules-reading'), { temperature: 99 }))

    const staff = testEnv.authenticatedContext('rules-staff').firestore()
    await assertFails(
      setDoc(doc(staff, 'storageRecords', 'rules-food'), {
        companyId,
        locationId: truckA,
        foodKey: 'dairy',
        quantity: 1,
        confirmedRange: { tempMin: 0, tempMax: 4, humidityMin: 80, humidityMax: 90 },
        createdAt: new Date(),
      }),
    )

    const other = testEnv.authenticatedContext('rules-other').firestore()
    await assertFails(getDoc(doc(other, 'locations', truckA)))

    const owner = testEnv.authenticatedContext('rules-owner').firestore()
    const newDriver = {
      companyId,
      companyName: 'Rules Co',
      role: 'driver',
      name: 'New Driver',
      email: 'rules-new-driver@coldsense.test',
      locationIds: [truckA],
    }
    const newStaff = {
      companyId,
      companyName: 'Rules Co',
      role: 'warehouseStaff',
      name: 'New Staff',
      email: 'rules-new-staff@coldsense.test',
      locationIds: [truckA],
    }
    await assertSucceeds(setDoc(doc(owner, 'users', 'rules-new-driver'), newDriver))
    await assertSucceeds(setDoc(doc(owner, 'users', 'rules-new-staff'), newStaff))
    await assertFails(
      setDoc(doc(owner, 'users', 'rules-foreign'), {
        ...newDriver,
        companyId: 'rules-other-co',
        companyName: 'Other Co',
        email: 'rules-foreign@coldsense.test',
      }),
    )
    await assertFails(setDoc(doc(driver, 'users', 'rules-by-driver'), newStaff))
    await assertFails(setDoc(doc(staff, 'users', 'rules-by-staff'), newStaff))

    await assertSucceeds(updateDoc(doc(owner, 'users', 'rules-staff'), { locationIds: [truckA] }))
    await assertSucceeds(updateDoc(doc(owner, 'users', driverId), { locationIds: [truckB] }))
    await assertFails(updateDoc(doc(driver, 'users', driverId), { locationIds: [truckA] }))
    await assertFails(updateDoc(doc(staff, 'users', 'rules-staff'), { locationIds: [truckB] }))
    await assertFails(updateDoc(doc(other, 'users', 'rules-staff'), { locationIds: [truckB] }))
    await assertFails(updateDoc(doc(owner, 'users', 'rules-owner'), { locationIds: [truckA] }))

    await assertFails(updateDoc(doc(owner, 'users', 'rules-staff'), { role: 'driver' }))
    await assertFails(updateDoc(doc(owner, 'users', driverId), { role: 'warehouseStaff' }))
    await assertFails(updateDoc(doc(owner, 'users', 'rules-owner'), { role: 'driver' }))
    await assertFails(updateDoc(doc(driver, 'users', driverId), { role: 'owner' }))
    await assertFails(updateDoc(doc(driver, 'users', 'rules-staff'), { role: 'driver' }))
    await assertFails(updateDoc(doc(driver, 'users', 'rules-owner'), { role: 'driver' }))
    await assertFails(updateDoc(doc(staff, 'users', 'rules-staff'), { role: 'driver' }))
    await assertFails(updateDoc(doc(staff, 'users', driverId), { role: 'warehouseStaff' }))
    await assertFails(updateDoc(doc(staff, 'users', 'rules-owner'), { role: 'driver' }))
    await assertFails(updateDoc(doc(other, 'users', 'rules-staff'), { role: 'driver' }))
    await assertFails(updateDoc(doc(other, 'users', driverId), { role: 'warehouseStaff' }))
    await assertFails(updateDoc(doc(other, 'users', 'rules-owner'), { role: 'driver' }))

    await assertFails(deleteDoc(doc(owner, 'users', 'rules-owner')))
    await assertFails(updateDoc(doc(owner, 'users', 'rules-owner'), { name: 'Taken' }))
    await assertFails(deleteDoc(doc(driver, 'users', 'rules-owner')))
    await assertFails(updateDoc(doc(driver, 'users', 'rules-owner'), { name: 'Taken' }))
    await assertFails(deleteDoc(doc(staff, 'users', 'rules-owner')))
    await assertFails(updateDoc(doc(staff, 'users', 'rules-owner'), { name: 'Taken' }))
    await assertFails(deleteDoc(doc(other, 'users', 'rules-owner')))
    await assertFails(updateDoc(doc(other, 'users', 'rules-owner'), { name: 'Taken' }))

    await assertFails(deleteDoc(doc(driver, 'users', 'rules-staff')))
    await assertFails(deleteDoc(doc(driver, 'users', 'rules-new-driver')))
    await assertFails(deleteDoc(doc(staff, 'users', driverId)))
    await assertFails(deleteDoc(doc(staff, 'users', 'rules-new-staff')))
    await assertFails(deleteDoc(doc(other, 'users', driverId)))
    await assertFails(deleteDoc(doc(other, 'users', 'rules-staff')))
    await assertSucceeds(deleteDoc(doc(owner, 'users', 'rules-new-driver')))
    await assertSucceeds(deleteDoc(doc(owner, 'users', 'rules-new-staff')))
    await assertSucceeds(deleteDoc(doc(owner, 'users', 'rules-staff')))
  })

  afterAll(async () => {
    if (!testEnv) {
      return
    }
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await deleteDoc(doc(db, 'readings', 'rules-reading'))
      await deleteDoc(doc(db, 'users', 'rules-owner'))
      await deleteDoc(doc(db, 'users', driverId))
      await deleteDoc(doc(db, 'users', 'rules-staff'))
      await deleteDoc(doc(db, 'users', 'rules-other'))
      await deleteDoc(doc(db, 'users', 'rules-new-driver'))
      await deleteDoc(doc(db, 'users', 'rules-new-staff'))
      await deleteDoc(doc(db, 'users', 'rules-foreign'))
      await deleteDoc(doc(db, 'users', 'rules-by-driver'))
      await deleteDoc(doc(db, 'users', 'rules-by-staff'))
      await deleteDoc(doc(db, 'locations', truckA))
      await deleteDoc(doc(db, 'locations', truckB))
      await deleteDoc(doc(db, 'companies', companyId))
      await deleteDoc(doc(db, 'companies', 'rules-other-co'))
    })
    await testEnv.cleanup()
  })
})
