# SmartCare Clinic — Administrator Setup Guide

This guide details the first-time administrator bootstrap, facility profiling, clinical department configuration, and branding setup for SmartCare Clinic.

---

## 1. Initial Administrator Bootstrap & Access Control

- **Primary Administrator**: Configured via secure Firestore security rules for verified email `nitesh933438@gmail.com`.
- **Zero Public Self-Service Admin Registration**: Frontend controls and Firestore rules prohibit unauthorized users from assigning themselves the `Admin` role. New staff accounts are created in `pending` status and require explicit Admin approval and role assignment.
- **Session Security**: Admin sessions require authenticated Google sign-in or verified Email/Password with session persistence.

---

## 2. Clinic Identity & Profile Configuration (`ClinicProfileTab.tsx`)

Navigate to **Settings -> Clinic Profile** as an Administrator to configure:
- **Clinic Name**: Official registered medical facility name (e.g., *SmartCare Clinic & Pharmacy*).
- **Tagline**: Professional subtitle (e.g., *Multi-Speciality OPD & Licensed Dispensing Pharmacy*).
- **Contact Details**: Official primary phone, support phone, emergency helpline, and support email.
- **Web & Physical Address**: Full street address, city, state, and pincode.
- **Statutory Registration & Licenses**: Clinical establishment registration number, GSTIN, and state drug license number.
- **Logo URL**: Secure HTTPS logo image URL or workspace asset path.

---

## 3. Operating Hours, Timezone & Currency

Under **Clinic Settings**:
- **Operating Hours**: Opening time (e.g., `08:30`) and closing time (`20:30`).
- **Weekly Holidays**: Select weekly closed days (e.g., `Sunday`).
- **Timezone**: Set clinic timezone (default `Asia/Kolkata` / IST). All daily summaries, token queues, and appointment schedules synchronize to this timezone.
- **Currency**: Set currency code (`INR`, `₹`) and display formatting.

---

## 4. Departments & Doctor Rosters (`DoctorsDepartmentsTab.tsx`)

Navigate to **Settings -> Doctors & Departments**:
- **Departments**: Add clinical specialties (e.g., *General Internal Medicine*, *Pediatrics*, *Orthopedics & Trauma*, *Obstetrics & Gynecology*).
- **Doctor Profiles**: Register attending physicians with their qualifications, registration numbers, working days, working hours (e.g., `09:00 AM - 02:00 PM`), slot duration (e.g., `15` or `30` mins), max daily capacity, consultation fees, and break times.

---

## 5. Invoice, Tax & Prescription Branding

- **Invoice Numbering**: Configure invoice prefix (`INV-2026-`) and sequential numbering.
- **GST / Tax Setup**: Configure applicable tax percentages (e.g., 5% GST on pharmacy medicines) and tax identification numbers.
- **Prescription Header & Footer**: Set standard clinic letterhead header text and professional dispensing pharmacy footer notes regarding medication storage and validity.
