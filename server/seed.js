import dotenv from "dotenv";
import bcrypt from "bcryptjs";
import { encryptSecret } from "./utils/secret.js";
import { connectDB } from "./config/db.js";
import User from "./models/User.js";
import Doctor from "./models/Doctor.js";
import Product from "./models/Product.js";
import TourPlan from "./models/TourPlan.js";
import CallLog from "./models/CallLog.js";
import Expense from "./models/Expense.js";
import Attendance from "./models/Attendance.js";
import LeaveRequest from "./models/LeaveRequest.js";

dotenv.config();

function daysAgo(n, hour = 10, minute = 30) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function dateStrDaysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

async function seed() {
  await connectDB();

  console.log("Clearing all existing collections...");
  await Promise.all([
    User.deleteMany({}),
    Doctor.deleteMany({}),
    Product.deleteMany({}),
    TourPlan.deleteMany({}),
    CallLog.deleteMany({}),
    Expense.deleteMany({}),
    Attendance.deleteMany({}),
    LeaveRequest.deleteMany({}),
  ]);

  const password = await bcrypt.hash("password123", 10);
  const passwordCipher = encryptSecret("password123");

  console.log("Creating users (1 Admin, 1 Manager, 5 MRs)...");
  const admin = await User.create({
    name: "Ahmed Khan",
    email: "admin@fieldforce.com",
    password,
    passwordCipher,
    role: "Admin",
    employeeCode: "ADM001",
  });

  const manager = await User.create({
    name: "Bilal Raza",
    email: "manager@fieldforce.com",
    password,
    passwordCipher,
    role: "Manager",
    territory: "Lahore Central",
    employeeCode: "MGR001",
  });

  const [mr1, mr2, mr3, mr4, mr5] = await User.insertMany([
    {
      name: "Sarah Chen",
      email: "mr1@fieldforce.com",
      password,
      passwordCipher,
      role: "MR",
      manager: manager._id,
      territory: "Gulberg & Model Town",
      employeeCode: "MR001",
    },
    {
      name: "Usman Tariq",
      email: "mr2@fieldforce.com",
      password,
      passwordCipher,
      role: "MR",
      manager: manager._id,
      territory: "DHA & Johar Town",
      employeeCode: "MR002",
    },
    {
      name: "Ayesha Siddiqui",
      email: "mr3@fieldforce.com",
      password,
      passwordCipher,
      role: "MR",
      manager: manager._id,
      territory: "Gulberg",
      employeeCode: "MR003",
    },
    {
      name: "Hamza Malik",
      email: "mr4@fieldforce.com",
      password,
      passwordCipher,
      role: "MR",
      manager: manager._id,
      territory: "Model Town",
      employeeCode: "MR004",
    },
    {
      name: "Zainab Noor",
      email: "mr5@fieldforce.com",
      password,
      passwordCipher,
      role: "MR",
      manager: manager._id,
      territory: "DHA",
      employeeCode: "MR005",
    },
  ]);

  console.log("Creating products...");
  const products = await Product.insertMany([
    { name: "Cardizem 50mg", category: "Cardiology", price: 450 },
    { name: "Lipovas 10mg", category: "Cardiology", price: 380 },
    { name: "Neurobion Forte", category: "Neurology", price: 520 },
    { name: "Panadex 500mg", category: "General", price: 120 },
    { name: "Gastrol-D", category: "Gastroenterology", price: 260 },
    { name: "Respira Syrup", category: "Respiratory", price: 210 },
  ]);

  console.log("Creating doctors and chemists (real Lahore locations)...");
  const doctors = await Doctor.insertMany([
    // --- Gulberg ---
    { name: "Gulberg Medical Complex", type: "Doctor", specialty: "Gynecology / IVF", clinicName: "Gulberg Medical Complex", address: "Chohan Tower, 16 Jail Rd, Shadman", territory: "Gulberg", latitude: 31.5362226, longitude: 74.3391886, createdBy: admin._id },
    { name: "Dr. Khalid", type: "Doctor", specialty: "General Physician", clinicName: "Doctor Khalid Clinic", address: "Gurumangat Rd, Gulberg III", territory: "Gulberg", latitude: 31.5081001, longitude: 74.3574873, createdBy: admin._id },
    { name: "Hijaz Hospital", type: "Doctor", specialty: "Multi-Specialty", clinicName: "Hijaz Hospital", address: "27-D-1 Sir Syed Rd, Gulberg III", territory: "Gulberg", latitude: 31.515285, longitude: 74.3456917, createdBy: admin._id },
    { name: "Bari Hospital", type: "Doctor", specialty: "Gynecology", clinicName: "Bari Hospital", address: "73A Gulberg Rd, Block G", territory: "Gulberg", latitude: 31.502037, longitude: 74.3447610, createdBy: admin._id },
    { name: "1st Health Pharmacy", type: "Chemist", clinicName: "1st Health Pharmacy", address: "57C Cantt", territory: "Gulberg", latitude: 31.5014794, longitude: 74.3625738, createdBy: admin._id },
    { name: "Khalid Pharmacy - Liberty Market", type: "Chemist", clinicName: "Khalid Pharmacy", address: "Block C2, Gulberg III", territory: "Gulberg", latitude: 31.5088125, longitude: 74.3461875, createdBy: admin._id },

    // --- Model Town ---
    { name: "Shamim Noor Clinic", type: "Doctor", specialty: "General Physician", clinicName: "Shamim Noor Clinic", address: "Model Town Extension, Block Q", territory: "Model Town", latitude: 31.4709375, longitude: 74.3303125, createdBy: admin._id },
    { name: "Dr. Umair Wahab", type: "Doctor", specialty: "ENT / Head & Neck", clinicName: "ENT Clinic", address: "Model Town Extension, Block M", territory: "Model Town", latitude: 31.4812231, longitude: 74.3123376, createdBy: admin._id },
    { name: "D Watson Chemist", type: "Chemist", clinicName: "D Watson Chemist", address: "Barkat Market, Garden Town", territory: "Model Town", latitude: 31.5006077, longitude: 74.3201645, createdBy: admin._id },

    // --- DHA ---
    { name: "Chughtai Medical Center DHA", type: "Doctor", specialty: "Diagnostics / Multi-Specialty", clinicName: "Chughtai Medical Center", address: "Phase IV DHA", territory: "DHA", latitude: 31.4618943, longitude: 74.3846877, createdBy: admin._id },
    { name: "DHA Hospital", type: "Doctor", specialty: "General Medicine", clinicName: "DHA Hospital", address: "W Block, Phase 3 DHA", territory: "DHA", latitude: 31.4770017, longitude: 74.3715638, createdBy: admin._id },
    { name: "PNP Plus Pharmacy DHA", type: "Chemist", clinicName: "PNP Plus Pharmacy", address: "Iqbal Park, DHA", territory: "DHA", latitude: 31.4998689, longitude: 74.3631036, createdBy: admin._id },

    // --- Johar Town ---
    { name: "Niazi Hospital", type: "Doctor", specialty: "General Medicine", clinicName: "Niazi Hospital", address: "Khayaban-e-Firdousi, Phase 1 Johar Town", territory: "Johar Town", latitude: 31.4694212, longitude: 74.2997532, createdBy: admin._id },
    { name: "Surgicare Hospital", type: "Doctor", specialty: "Gynecology / OBGYN", clinicName: "Surgicare Hospital", address: "Phase 2, Johar Town", territory: "Johar Town", latitude: 31.4730484, longitude: 74.2584375, createdBy: admin._id },
  ]);

  const currentMonth = new Date().toISOString().slice(0, 7);

  console.log("Creating tour plans...");
  await TourPlan.insertMany([
    {
      user: mr1._id,
      month: currentMonth,
      status: "Approved",
      managerComment: "Good coverage across Gulberg and Model Town.",
      entries: [
        { contact: doctors[1]._id, date: daysAgo(3), visited: true },
        { contact: doctors[2]._id, date: daysAgo(1), visited: true },
        { contact: doctors[6]._id, date: daysAgo(-1), visited: false },
        { contact: doctors[5]._id, date: daysAgo(-2), visited: false },
      ],
    },
    {
      user: mr2._id,
      month: currentMonth,
      status: "Approved",
      managerComment: "Approved for DHA and Johar Town.",
      entries: [
        { contact: doctors[9]._id, date: daysAgo(4), visited: true },
        { contact: doctors[12]._id, date: daysAgo(2), visited: true },
        { contact: doctors[13]._id, date: daysAgo(-1), visited: false },
      ],
    },
    {
      user: mr3._id,
      month: currentMonth,
      status: "Pending",
      entries: [
        { contact: doctors[0]._id, date: daysAgo(-1), visited: false },
        { contact: doctors[3]._id, date: daysAgo(-2), visited: false },
        { contact: doctors[4]._id, date: daysAgo(-3), visited: false },
      ],
    },
    {
      user: mr4._id,
      month: currentMonth,
      status: "Approved",
      entries: [
        { contact: doctors[6]._id, date: daysAgo(2), visited: true },
        { contact: doctors[7]._id, date: daysAgo(0), visited: true },
        { contact: doctors[8]._id, date: daysAgo(-2), visited: false },
      ],
    },
    {
      user: mr5._id,
      month: currentMonth,
      status: "Draft",
      entries: [
        { contact: doctors[10]._id, date: daysAgo(-1), visited: false },
        { contact: doctors[11]._id, date: daysAgo(-3), visited: false },
      ],
    },
  ]);

  console.log("Creating call logs (visit reports)...");
  await CallLog.insertMany([
    {
      user: mr1._id,
      contact: doctors[1]._id, // Dr. Khalid
      productsDiscussed: [products[0]._id, products[1]._id],
      samplesGiven: [{ product: products[0]._id, quantity: 6 }],
      notes: "Discussed Cardizem 50mg dosage compliance with hypertension patients. Doctor requested follow-up literature.",
      visitDate: daysAgo(3, 11, 15),
    },
    {
      user: mr1._id,
      contact: doctors[2]._id, // Hijaz Hospital
      productsDiscussed: [products[2]._id, products[3]._id],
      samplesGiven: [{ product: products[2]._id, quantity: 10 }],
      notes: "Met cardiology and OPD physicians; strong interest in Neurobion Forte stock availability.",
      visitDate: daysAgo(1, 14, 20),
    },
    {
      user: mr1._id,
      contact: doctors[5]._id, // Khalid Pharmacy
      productsDiscussed: [products[3]._id, products[4]._id],
      samplesGiven: [],
      notes: "Checked retail shelf stock for Panadex 500mg and Gastrol-D. Confirmed weekly distributor delivery.",
      visitDate: daysAgo(6, 16, 40),
    },
    {
      user: mr2._id,
      contact: doctors[9]._id, // Chughtai Medical Center DHA
      productsDiscussed: [products[0]._id, products[4]._id],
      samplesGiven: [{ product: products[4]._id, quantity: 8 }],
      notes: "Detailed Gastrol-D efficacy for acid reflux cases; left starter sample packs.",
      visitDate: daysAgo(4, 10, 45),
    },
    {
      user: mr2._id,
      contact: doctors[12]._id, // Niazi Hospital
      productsDiscussed: [products[1]._id, products[3]._id],
      samplesGiven: [{ product: products[1]._id, quantity: 5 }],
      notes: "Reviewed Lipovas 10mg lipid profile study with senior medical officer.",
      visitDate: daysAgo(2, 12, 10),
    },
    {
      user: mr2._id,
      contact: doctors[13]._id, // Surgicare Hospital
      productsDiscussed: [products[2]._id],
      samplesGiven: [{ product: products[2]._id, quantity: 4 }],
      notes: "OBGYN department follow-up on Neurobion Forte supplementation.",
      visitDate: daysAgo(7, 15, 5),
    },
    {
      user: mr3._id,
      contact: doctors[0]._id, // Gulberg Medical Complex
      productsDiscussed: [products[2]._id, products[4]._id],
      samplesGiven: [{ product: products[2]._id, quantity: 6 }],
      notes: "Product presentation completed with clinic consultants. Positive feedback on tolerability.",
      visitDate: daysAgo(2, 11, 0),
    },
    {
      user: mr3._id,
      contact: doctors[3]._id, // Bari Hospital
      productsDiscussed: [products[3]._id, products[5]._id],
      samplesGiven: [{ product: products[5]._id, quantity: 5 }],
      notes: "Discussed Respira Syrup seasonal demand and pediatric dosing guide.",
      visitDate: daysAgo(5, 13, 30),
    },
    {
      user: mr4._id,
      contact: doctors[6]._id, // Shamim Noor Clinic
      productsDiscussed: [products[3]._id, products[5]._id],
      samplesGiven: [{ product: products[3]._id, quantity: 12 }],
      notes: "Routine GP call; doctor satisfied with Panadex 500mg availability at nearby pharmacies.",
      visitDate: daysAgo(2, 10, 20),
    },
    {
      user: mr4._id,
      contact: doctors[7]._id, // Dr. Umair Wahab
      productsDiscussed: [products[5]._id, products[2]._id],
      samplesGiven: [{ product: products[5]._id, quantity: 8 }],
      notes: "ENT clinic visit focusing on Respira Syrup for upper respiratory relief.",
      visitDate: daysAgo(0, 11, 45),
    },
    {
      user: mr5._id,
      contact: doctors[10]._id, // DHA Hospital
      productsDiscussed: [products[0]._id, products[1]._id],
      samplesGiven: [{ product: products[0]._id, quantity: 6 }],
      notes: "Cardiology ward briefing on Cardizem 50mg and Lipovas 10mg.",
      visitDate: daysAgo(1, 15, 15),
    },
    {
      user: mr5._id,
      contact: doctors[11]._id, // PNP Plus Pharmacy DHA
      productsDiscussed: [products[4]._id, products[5]._id],
      samplesGiven: [],
      notes: "Verified pharmacy inventory levels and updated promotional display stand.",
      visitDate: daysAgo(3, 17, 0),
    },
  ]);

  console.log("Creating expense claims...");
  await Expense.insertMany([
    {
      user: mr1._id,
      date: daysAgo(3),
      category: "Fuel",
      amount: 2400,
      description: "Field bike fuel for Gulberg and Shadman clinic visits",
      status: "Approved",
      managerComment: "Approved per monthly fuel allowance.",
    },
    {
      user: mr1._id,
      date: daysAgo(1),
      category: "Food",
      amount: 950,
      description: "Working lunch between Hijaz Hospital and Model Town calls",
      status: "Pending",
    },
    {
      user: mr2._id,
      date: daysAgo(4),
      category: "Travel",
      amount: 3100,
      description: "DHA Phase IV to Johar Town Phase 2 round-trip conveyance",
      status: "Approved",
      managerComment: "Verified against tour plan.",
    },
    {
      user: mr2._id,
      date: daysAgo(2),
      category: "Other",
      amount: 1200,
      description: "Printed product dosage cards for hospital OPD",
      status: "Rejected",
      managerComment: "Use head-office marketing stock for printed brochures.",
    },
    {
      user: mr3._id,
      date: daysAgo(2),
      category: "Fuel",
      amount: 1850,
      description: "Fuel refill for Gulberg III & Jail Road territory rounds",
      status: "Approved",
      managerComment: "Approved.",
    },
    {
      user: mr3._id,
      date: daysAgo(0),
      category: "Food",
      amount: 800,
      description: "Field lunch during full-day clinic coverage",
      status: "Pending",
    },
    {
      user: mr4._id,
      date: daysAgo(2),
      category: "Travel",
      amount: 1600,
      description: "Model Town and Garden Town pharmacy visits transport",
      status: "Approved",
      managerComment: "Approved.",
    },
    {
      user: mr4._id,
      date: daysAgo(1),
      category: "Other",
      amount: 650,
      description: "Courier dispatch for urgent sample packs",
      status: "Pending",
    },
    {
      user: mr5._id,
      date: daysAgo(3),
      category: "Fuel",
      amount: 2200,
      description: "DHA Phase 3 & Iqbal Park field travel fuel",
      status: "Approved",
      managerComment: "Approved.",
    },
    {
      user: mr5._id,
      date: daysAgo(1),
      category: "Food",
      amount: 1100,
      description: "Refreshments during DHA Hospital cardiology briefing",
      status: "Pending",
    },
  ]);

  console.log("Creating attendance records...");
  await Attendance.insertMany([
    { user: mr1._id, date: dateStrDaysAgo(2), punchIn: daysAgo(2, 9, 5), punchOut: daysAgo(2, 17, 30) },
    { user: mr1._id, date: dateStrDaysAgo(1), punchIn: daysAgo(1, 9, 12), punchOut: daysAgo(1, 17, 45) },
    { user: mr1._id, date: dateStrDaysAgo(0), punchIn: daysAgo(0, 9, 3) },

    { user: mr2._id, date: dateStrDaysAgo(2), punchIn: daysAgo(2, 9, 20), punchOut: daysAgo(2, 18, 0) },
    { user: mr2._id, date: dateStrDaysAgo(1), punchIn: daysAgo(1, 9, 15), punchOut: daysAgo(1, 17, 25) },
    { user: mr2._id, date: dateStrDaysAgo(0), punchIn: daysAgo(0, 9, 10) },

    { user: mr3._id, date: dateStrDaysAgo(2), punchIn: daysAgo(2, 8, 55), punchOut: daysAgo(2, 17, 15) },
    { user: mr3._id, date: dateStrDaysAgo(0), punchIn: daysAgo(0, 9, 18) },

    { user: mr4._id, date: dateStrDaysAgo(1), punchIn: daysAgo(1, 9, 0), punchOut: daysAgo(1, 17, 10) },
    { user: mr4._id, date: dateStrDaysAgo(0), punchIn: daysAgo(0, 9, 25) },

    { user: mr5._id, date: dateStrDaysAgo(1), punchIn: daysAgo(1, 9, 30), punchOut: daysAgo(1, 17, 50) },
  ]);

  console.log("Creating leave requests...");
  await LeaveRequest.insertMany([
    {
      user: mr1._id,
      fromDate: daysAgo(-10),
      toDate: daysAgo(-9),
      reason: "Family wedding in Islamabad",
      status: "Approved",
      managerComment: "Approved. Coordinate Gulberg visits with Ayesha.",
    },
    {
      user: mr2._id,
      fromDate: daysAgo(12),
      toDate: daysAgo(12),
      reason: "Personal medical appointment",
      status: "Approved",
      managerComment: "Approved.",
    },
    {
      user: mr3._id,
      fromDate: daysAgo(-5),
      toDate: daysAgo(-4),
      reason: "Attending sister's graduation ceremony",
      status: "Pending",
    },
    {
      user: mr4._id,
      fromDate: daysAgo(9),
      toDate: daysAgo(8),
      reason: "Short family trip",
      status: "Rejected",
      managerComment: "Month-end pharmacy audit scheduled on these dates.",
    },
    {
      user: mr5._id,
      fromDate: daysAgo(-7),
      toDate: daysAgo(-7),
      reason: "Vehicle maintenance and registration renewal",
      status: "Pending",
    },
  ]);

  console.log("\nSeed complete! All collections reset and populated cleanly.");
  console.log("Demo accounts (password for all: password123):");
  console.log("  Admin:   admin@fieldforce.com");
  console.log("  Manager: manager@fieldforce.com");
  console.log("  MR 1:    mr1@fieldforce.com (Sarah Chen)");
  console.log("  MR 2:    mr2@fieldforce.com (Usman Tariq)");
  console.log("  MR 3:    mr3@fieldforce.com (Ayesha Siddiqui)");
  console.log("  MR 4:    mr4@fieldforce.com (Hamza Malik)");
  console.log("  MR 5:    mr5@fieldforce.com (Zainab Noor)");
  process.exit(0);
}

seed().catch((err) => {
  console.error(err);
  process.exit(1);
});
