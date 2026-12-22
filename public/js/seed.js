/**
 * PocketOffline — Idempotent Demo Data Seeder
 * Preserves original demo-1 & demo-2 IDs and adds rich CRM/team/billing examples.
 */

import {
  putJob, putCustomer, putTechnician, putInvoice, logActivity, getJob
} from './db.js';
import { uuid } from './utils.js';

export async function seedDemoData() {
  const now = Date.now();
  const day = 86_400_000;

  const technicians = [
    {
      id: 'tech-1',
      name: 'Maya Patel',
      email: 'maya.patel@clouddynasty.example',
      phone: '+1 555-0101',
      role: 'admin',
      specialty: 'HVAC & Controls',
      status: 'available',
      hoursPerWeek: 40,
      workingHours: 'Mon–Fri · 07:30–16:00',
      createdAt: now - 60 * day,
      updatedAt: now - 2 * day
    },
    {
      id: 'tech-2',
      name: 'Daniel Brooks',
      email: 'daniel.brooks@clouddynasty.example',
      phone: '+1 555-0142',
      role: 'dispatcher',
      specialty: 'Boilers & Pressure Vessels',
      status: 'on_job',
      hoursPerWeek: 40,
      workingHours: 'Mon–Fri · 08:00–16:30',
      createdAt: now - 55 * day,
      updatedAt: now - day
    },
    {
      id: 'tech-3',
      name: 'Sofia Alvarez',
      email: 'sofia.alvarez@clouddynasty.example',
      phone: '+1 555-0188',
      role: 'technician',
      specialty: 'Electrical & Backup Power',
      status: 'available',
      hoursPerWeek: 36,
      workingHours: 'Tue–Sat · 08:00–15:30',
      createdAt: now - 40 * day,
      updatedAt: now - 3 * day
    }
  ];

  const customers = [
    {
      id: 'cust-1',
      name: 'Meridian Towers',
      contactName: 'Hannah Lee',
      email: 'facilities@meridiantowers.example',
      phone: '+1 555-0210',
      addresses: [
        { id: 'addr-1', label: 'Main Tower Basement', address: '420 Meridian Ave, Mech Room B-12', lat: 37.7897, lng: -122.4014 },
        { id: 'addr-1b', label: 'East Wing Penthouse', address: '424 Meridian Ave, Roof Deck 18', lat: 37.7902, lng: -122.4008 }
      ],
      assets: [
        { id: 'ast-1', name: 'RTU-04 Air Handler', serial: 'TRN-88412-B', installed: '2021-05-14' },
        { id: 'ast-2', name: 'VFD Drive Panel', serial: 'ABB-3319-X', installed: '2022-11-03' }
      ],
      comms: [
        { id: 'cm-1', channel: 'Phone', note: 'Confirmed basement badge pickup at front desk.', at: now - 2 * day }
      ],
      notes: 'Zero cellular signal below level B-2. Always bring offline checklist pack.',
      createdAt: now - 45 * day,
      updatedAt: now - 2 * day
    },
    {
      id: 'cust-2',
      name: 'Rural School District',
      contactName: 'Arthur Gomez',
      email: 'agomez@ruralsd.example',
      phone: '+1 555-0299',
      addresses: [
        { id: 'addr-2', label: 'Main Heating Plant', address: '1800 County Rd 14, Main Plant', lat: 38.5449, lng: -121.7405 }
      ],
      assets: [
        { id: 'ast-3', name: 'Cleaver-Brooks Boiler #2', serial: 'CB-700-1922', installed: '2018-09-01' }
      ],
      comms: [
        { id: 'cm-2', channel: 'Email', note: 'Requested annual safety certificate PDF after sign-off.', at: now - 4 * day }
      ],
      notes: 'No cell coverage inside boiler house. Sync forms back at highway gate.',
      createdAt: now - 50 * day,
      updatedAt: now - 3 * day
    },
    {
      id: 'cust-3',
      name: 'Northgate Cold Storage',
      contactName: 'Priya Nair',
      email: 'ops@northgatecold.example',
      phone: '+1 555-0354',
      addresses: [
        { id: 'addr-3', label: 'Loading Dock Bay 3', address: '95 Harbor Pkwy, Bay 3', lat: 37.8044, lng: -122.2712 }
      ],
      assets: [
        { id: 'ast-4', name: 'Standby Generator 250kW', serial: 'CAT-G250-901', installed: '2020-03-20' }
      ],
      comms: [],
      notes: 'Safety vest and hearing protection required.',
      createdAt: now - 30 * day,
      updatedAt: now - day
    }
  ];

  const jobs = [
    {
      id: 'demo-1',
      title: 'HVAC Filter Replacement',
      client: 'Meridian Towers',
      customerId: 'cust-1',
      address: '420 Meridian Ave, Mech Room B-12',
      lat: 37.7897,
      lng: -122.4014,
      assignedTo: 'tech-1',
      priority: 'high',
      status: 'open',
      syncStatus: 'local',
      recurrence: 'quarterly',
      scheduledFor: now + 2 * 3_600_000,
      dueDate: now + day,
      estimatedValue: 485,
      checklist: [
        { id: 'c1', text: 'Shut down unit & lockout', done: true },
        { id: 'c2', text: 'Remove old filter & bag', done: true },
        { id: 'c3', text: 'Install new MERV-13 filter', done: false },
        { id: 'c4', text: 'Inspect belts & bearings', done: false },
        { id: 'c5', text: 'Restart & verify airflow', done: false }
      ],
      form: {
        filterSize: '20x25x4 MERV-13',
        parts: '20x25x4 MERV-13 (x4)',
        serial: 'TRN-88412-B',
        notes: 'Basement corridor humid; check condensate pan.',
        hours: '1.5'
      },
      notesLog: [
        { id: uuid(), text: 'Checked in at security desk and collected B-12 keycard.', author: 'Maya Patel', at: now - 3_600_000 }
      ],
      history: [{ id: uuid(), action: 'Demo job created', at: now - day }],
      signature: null,
      version: 1,
      archived: false,
      createdAt: now - day,
      updatedAt: now - 3_600_000
    },
    {
      id: 'demo-2',
      title: 'Boiler Safety Inspection',
      client: 'Rural School District',
      customerId: 'cust-2',
      address: '1800 County Rd 14, Main Plant',
      lat: 38.5449,
      lng: -121.7405,
      assignedTo: 'tech-2',
      priority: 'urgent',
      status: 'in_progress',
      syncStatus: 'local',
      recurrence: 'yearly',
      scheduledFor: now - 2 * day,
      dueDate: now - 6 * 3_600_000, // intentionally overdue to showcase alerts
      estimatedValue: 920,
      checklist: [
        { id: 'c1', text: 'Visual inspection of vessel', done: true },
        { id: 'c2', text: 'Test low-water cutoff', done: false },
        { id: 'c3', text: 'Check relief valve operation', done: false },
        { id: 'c4', text: 'Record pressure & temp', done: false },
        { id: 'c5', text: 'Sign safety log', done: false }
      ],
      form: {
        pressure: '14.5 psi',
        temperature: '218 °F',
        serial: 'CB-700-1922',
        notes: 'Gauge glass slightly clouded; recommend swap on next PM.',
        inspector: 'Daniel Brooks',
        hours: '2.25'
      },
      notesLog: [],
      history: [{ id: uuid(), action: 'Marked In Progress', at: now - 7_200_000 }],
      signature: null,
      version: 1,
      archived: false,
      createdAt: now - 2 * day,
      updatedAt: now - 7_200_000
    },
    {
      id: 'demo-3',
      title: 'Standby Generator Load Test',
      client: 'Northgate Cold Storage',
      customerId: 'cust-3',
      address: '95 Harbor Pkwy, Bay 3',
      lat: 37.8044,
      lng: -122.2712,
      assignedTo: 'tech-3',
      priority: 'normal',
      status: 'complete',
      syncStatus: 'synced',
      remoteId: 'local_sync_demo-3',
      recurrence: 'monthly',
      scheduledFor: now - 4 * day,
      dueDate: now - 3 * day,
      estimatedValue: 760,
      checklist: [
        { id: 'g1', text: 'Check coolant & oil levels', done: true },
        { id: 'g2', text: 'Test automatic transfer switch', done: true },
        { id: 'g3', text: 'Run 30-min load bank test', done: true },
        { id: 'g4', text: 'Verify battery charger output', done: true }
      ],
      form: {
        parts: 'Fuel stabilizer (1 qt)',
        serial: 'CAT-G250-901',
        notes: 'All phases balanced within 2%. Voltage steady at 480V.',
        hours: '3.0'
      },
      notesLog: [],
      history: [
        { id: uuid(), action: 'Completed on site', at: now - 3 * day },
        { id: uuid(), action: 'Processed via Local Outbox', at: now - 3 * day + 60_000 }
      ],
      signature: null,
      version: 2,
      archived: false,
      createdAt: now - 5 * day,
      updatedAt: now - 3 * day
    },
    {
      id: 'demo-4',
      title: 'Rooftop Chiller Controls Calibration',
      client: 'Meridian Towers',
      customerId: 'cust-1',
      address: '424 Meridian Ave, Roof Deck 18',
      lat: 37.7902,
      lng: -122.4008,
      assignedTo: 'tech-1',
      priority: 'low',
      status: 'complete',
      syncStatus: 'synced',
      remoteId: 'local_sync_demo-4',
      recurrence: 'none',
      scheduledFor: now - 9 * day,
      dueDate: now - 8 * day,
      estimatedValue: 640,
      checklist: [
        { id: 'r1', text: 'Verify sensor offsets', done: true },
        { id: 'r2', text: 'Calibrate PID loop', done: true },
        { id: 'r3', text: 'Document baseline setpoints', done: true }
      ],
      form: {
        serial: 'ABB-3319-X',
        parts: 'NTC thermistor sensor',
        notes: 'Setpoint holding ±0.4°F under midday load.',
        hours: '2.0'
      },
      notesLog: [],
      history: [{ id: uuid(), action: 'Completed on site', at: now - 8 * day }],
      signature: null,
      version: 2,
      archived: false,
      createdAt: now - 10 * day,
      updatedAt: now - 8 * day
    }
  ];

  const invoices = [
    {
      id: 'inv-demo-1',
      number: 'INV-1001',
      docType: 'invoice',
      jobId: 'demo-3',
      customerId: 'cust-3',
      customerName: 'Northgate Cold Storage',
      status: 'paid',
      dueDate: now - day,
      taxRate: 8.5,
      discountType: 'amount',
      discountValue: 0,
      items: [
        { id: 'li-1', description: 'Generator Load Bank Test (3 hrs)', qty: 3, unitPrice: 185 },
        { id: 'li-2', description: 'Fuel Stabilizer & Consumables', qty: 1, unitPrice: 45 },
        { id: 'li-3', description: 'Emergency Dispatch Readiness Fee', qty: 1, unitPrice: 160 }
      ],
      payments: [
        { id: 'pay-1', amount: 824.60, method: 'Check', reference: 'CHK-4418', note: 'Recorded offline from AP receipt', recordedAt: now - 2 * day }
      ],
      notes: 'Thank you for your business. Offline ledger entry.',
      createdAt: now - 3 * day,
      updatedAt: now - 2 * day
    },
    {
      id: 'inv-demo-2',
      number: 'INV-1002',
      docType: 'invoice',
      jobId: 'demo-4',
      customerId: 'cust-1',
      customerName: 'Meridian Towers',
      status: 'unpaid',
      dueDate: now + 7 * day,
      taxRate: 8.5,
      discountType: 'percent',
      discountValue: 5,
      items: [
        { id: 'li-4', description: 'Controls Calibration Labor', qty: 2, unitPrice: 225 },
        { id: 'li-5', description: 'NTC Thermistor Sensor', qty: 1, unitPrice: 190 }
      ],
      payments: [],
      notes: 'Net 15 terms.',
      createdAt: now - 7 * day,
      updatedAt: now - 7 * day
    },
    {
      id: 'est-demo-1',
      number: 'EST-2001',
      docType: 'estimate',
      jobId: 'demo-2',
      customerId: 'cust-2',
      customerName: 'Rural School District',
      status: 'sent',
      dueDate: now + 14 * day,
      taxRate: 8.5,
      discountType: 'amount',
      discountValue: 50,
      items: [
        { id: 'li-6', description: 'Annual Boiler Safety Inspection', qty: 1, unitPrice: 680 },
        { id: 'li-7', description: 'Sight Glass Replacement Kit', qty: 1, unitPrice: 240 }
      ],
      payments: [],
      notes: 'Valid for 30 days.',
      createdAt: now - day,
      updatedAt: now - day
    }
  ];

  for (const t of technicians) await putTechnician(t);
  for (const c of customers) await putCustomer(c);
  for (const j of jobs) {
    const existing = await getJob(j.id);
    if (!existing) await putJob(j);
  }
  for (const inv of invoices) await putInvoice(inv);

  await logActivity({
    type: 'seed',
    entityType: 'system',
    message: 'Loaded demo workspace data (customers, team, work orders & billing).'
  });
}
