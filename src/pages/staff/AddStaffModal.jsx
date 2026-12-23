import React, { useState, useEffect } from 'react';
import {
  X,
  Save,
  Shield,
  Check,
  ArrowRight,
  ArrowLeft,
  User,
  Phone,
  Mail,
  MapPin,
  Briefcase,
  Calendar,
  Clock,
  IndianRupee,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  FileText,
  Key,
  Layers,
  Sparkles
} from 'lucide-react';
import { fetchDoctorShifts } from '../../api/shiftApi';

const PERMISSION_OPTIONS = [
  { id: 'Dashboard', label: 'Dashboard', desc: 'Overview, analytics & quick statistics' },
  { id: 'OPD', label: 'OPD Queue', desc: 'Manage patient appointments and OPD queues' },
  { id: 'Receipt', label: 'Billing & Receipt', desc: 'Create receipts, payments, and invoices' },
  { id: 'Attendance', label: 'Attendance', desc: 'Punch in/out, view records & leaves' },
  { id: 'Staff', label: 'Staff Management', desc: 'View, add, and manage staff members' },
  { id: 'Reschedule', label: 'Reschedule', desc: 'Reschedule patient consultation slots' },
  { id: 'Refund', label: 'Refund', desc: 'Process payment refunds for patients' },
  { id: 'Reports', label: 'Reports', desc: 'View revenue, patient, and doctor reports' },
  { id: 'Setting', label: 'Settings', desc: 'Clinic settings, slots, shifts & doctor profile' },
];

const AddStaffModal = ({ isOpen, onClose, onSave, initialData }) => {
  const [step, setStep] = useState(1); // 1 = Profile & Contact, 2 = Shift & Compensation, 3 = Access & Permissions
  const [showPassword, setShowPassword] = useState(false);
  const [shifts, setShifts] = useState([]);
  const [loadingShifts, setLoadingShifts] = useState(false);
  const [formError, setFormError] = useState('');

  // Default state aligned with backend schema
  const defaultState = {
    name: '',
    phone: '',
    email: '',
    staffId: '',
    designation: '',
    speciality: '',
    experience: '',
    joining_date: '',
    address: '',
    emergency_contact: '',
    notes: '',
    shift_id: '',
    shift_name: '',
    salary_type: 'monthly',
    base_salary: '',
    paid_leaves_per_month: 1,
    include_sundays: false,
    allowances: '',
    deductions: '',
    status: 'active',
    password: '',
    confirmPassword: '',
    phonenumberID: '',
    accessToken: '',
    permissions: ['Dashboard', 'OPD', 'Receipt', 'Attendance'],
  };

  const [formData, setFormData] = useState(defaultState);

  // Load shifts for current doctor
  useEffect(() => {
    if (!isOpen) return;

    const loadShifts = async () => {
      setLoadingShifts(true);
      try {
        const res = await fetchDoctorShifts();
        let list = [];
        if (Array.isArray(res)) {
          list = res;
        } else if (res && Array.isArray(res.data)) {
          list = res.data;
        } else if (res && Array.isArray(res.shifts)) {
          list = res.shifts;
        }
        setShifts(list);
      } catch (err) {
        console.warn('Could not load shifts for staff modal:', err);
      } finally {
        setLoadingShifts(false);
      }
    };

    loadShifts();
  }, [isOpen]);

  // Reset or populate state when modal opens or initialData changes
  useEffect(() => {
    if (isOpen) {
      setStep(1);
      setFormError('');
      if (initialData) {
        setFormData({
          _id: initialData._id,
          name: initialData.name || initialData.staff_name || '',
          phone: initialData.phone || initialData.mobile_number || '',
          email: initialData.email || '',
          staffId: initialData.staffId || initialData.EmpID || '',
          designation: initialData.designation || initialData.specialization || initialData.speciality || '',
          speciality: initialData.speciality || initialData.specialization || '',
          experience: initialData.experience || '',
          joining_date: initialData.joining_date ? String(initialData.joining_date).substring(0, 10) : '',
          address: initialData.address || '',
          emergency_contact: initialData.emergency_contact || '',
          notes: initialData.notes || '',
          shift_id: initialData.shift_id || '',
          shift_name: initialData.shift_name || '',
          salary_type: initialData.salary_type || 'monthly',
          base_salary: initialData.base_salary !== undefined ? initialData.base_salary : '',
          paid_leaves_per_month: initialData.paid_leaves_per_month !== undefined ? initialData.paid_leaves_per_month : 1,
          include_sundays: false,
          allowances: initialData.allowances !== undefined ? initialData.allowances : '',
          deductions: initialData.deductions !== undefined ? initialData.deductions : '',
          status: initialData.status || 'active',
          password: '',
          confirmPassword: '',
          phonenumberID: initialData.phonenumberID || '',
          accessToken: initialData.accessToken || '',
          permissions: Array.isArray(initialData.permissions) ? initialData.permissions : ['Dashboard', 'OPD', 'Receipt', 'Attendance'],
        });
      } else {
        setFormData(defaultState);
      }
    }
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value,
    }));
    setFormError('');
  };

  const handleShiftSelect = (e) => {
    const selectedId = e.target.value;
    if (!selectedId) {
      setFormData((prev) => ({ ...prev, shift_id: '', shift_name: '' }));
      return;
    }
    const found = shifts.find((s) => s._id === selectedId);
    setFormData((prev) => ({
      ...prev,
      shift_id: selectedId,
      shift_name: found ? found.shift_name : '',
    }));
  };

  const togglePermission = (permId) => {
    setFormData((prev) => {
      const exists = prev.permissions.includes(permId);
      return {
        ...prev,
        permissions: exists
          ? prev.permissions.filter((p) => p !== permId)
          : [...prev.permissions, permId],
      };
    });
  };

  const selectAllPermissions = () => {
    setFormData((prev) => ({
      ...prev,
      permissions: PERMISSION_OPTIONS.map((p) => p.id),
    }));
  };

  const clearAllPermissions = () => {
    setFormData((prev) => ({
      ...prev,
      permissions: [],
    }));
  };

  // Step 1 Validation -> Move to Step 2
  const handleNextToStep2 = (e) => {
    if (e) e.preventDefault();
    if (!formData.name.trim()) {
      setFormError('Staff name is required.');
      return;
    }
    const rawDigits = formData.phone.replace(/\D/g, '');
    if (!rawDigits || rawDigits.length < 10) {
      setFormError('A valid 10-digit phone number is required.');
      return;
    }
    setFormError('');
    setStep(2);
  };

  // Step 2 Validation -> Move to Step 3
  const handleNextToStep3 = (e) => {
    if (e) e.preventDefault();
    if (formData.base_salary && parseFloat(formData.base_salary) < 0) {
      setFormError('Base salary must be non-negative.');
      return;
    }
    setFormError('');
    setStep(3);
  };

  // Final Save
  const handleSubmit = (e) => {
    if (e) e.preventDefault();
    if (formData.password && formData.password !== formData.confirmPassword) {
      setFormError('Passwords do not match!');
      return;
    }
    setFormError('');
    onSave(formData);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3 sm:p-4 animate-in fade-in zoom-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl max-h-[92vh] overflow-hidden flex flex-col border border-slate-100">

        {/* --- Header & Step Progress --- */}
        <div className="flex flex-col border-b border-slate-100 bg-slate-50/70">
          <div className="flex justify-between items-center p-5 pb-3">
            <div>
              <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2">
                <span className="w-8 h-8 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center text-sm font-semibold">
                  {initialData ? '✎' : '+'}
                </span>
                {initialData ? 'Edit Staff Member' : 'Add New Staff Member'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {step === 1 && 'Step 1 of 3: Personal & Contact Information'}
                {step === 2 && 'Step 2 of 3: Shift Assignment & Compensation Setup'}
                {step === 3 && 'Step 3 of 3: Credentials & System Access'}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-full transition-colors"
            >
              <X size={20} />
            </button>
          </div>

          {/* Stepper Tabs */}
          <div className="grid grid-cols-3 px-6 text-xs font-semibold border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep(1)}
              className={`py-2.5 text-center border-b-2 transition-all flex items-center justify-center gap-1.5 ${
                step === 1
                  ? 'border-teal-600 text-teal-700 bg-white font-bold'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              <span className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center ${step === 1 ? 'bg-teal-600 text-white' : 'bg-slate-200 text-slate-600'}`}>1</span>
              <span>Profile</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (formData.name.trim() && formData.phone.trim()) setStep(2);
              }}
              className={`py-2.5 text-center border-b-2 transition-all flex items-center justify-center gap-1.5 ${
                step === 2
                  ? 'border-teal-600 text-teal-700 bg-white font-bold'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              <span className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center ${step === 2 ? 'bg-teal-600 text-white' : 'bg-slate-200 text-slate-600'}`}>2</span>
              <span>Shift & Salary</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (formData.name.trim() && formData.phone.trim()) setStep(3);
              }}
              className={`py-2.5 text-center border-b-2 transition-all flex items-center justify-center gap-1.5 ${
                step === 3
                  ? 'border-teal-600 text-teal-700 bg-white font-bold'
                  : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
            >
              <span className={`w-5 h-5 rounded-full text-[11px] flex items-center justify-center ${step === 3 ? 'bg-teal-600 text-white' : 'bg-slate-200 text-slate-600'}`}>3</span>
              <span>Permissions</span>
            </button>
          </div>
        </div>

        {/* --- Form Error Alert --- */}
        {formError && (
          <div className="mx-6 mt-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2">
            <AlertCircle size={16} className="shrink-0" />
            <span>{formError}</span>
          </div>
        )}

        {/* --- Body Content --- */}
        <div className="overflow-y-auto p-6 flex-1 bg-white space-y-6">

          {/* ==================== STEP 1: PERSONAL & CONTACT ==================== */}
          {step === 1 && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <InputGroup
                  label="Full Name *"
                  name="name"
                  value={formData.name}
                  onChange={handleChange}
                  placeholder="e.g. Ramesh Kumar"
                  icon={User}
                  required
                />
                <InputGroup
                  label="Phone Number (10 digits) *"
                  name="phone"
                  value={formData.phone}
                  onChange={handleChange}
                  placeholder="e.g. 9876543210"
                  icon={Phone}
                  required
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <InputGroup
                  label="Email Address"
                  name="email"
                  type="email"
                  value={formData.email}
                  onChange={handleChange}
                  placeholder="ramesh@example.com"
                  icon={Mail}
                />
                <InputGroup
                  label="Staff / Employee ID"
                  name="staffId"
                  value={formData.staffId}
                  onChange={handleChange}
                  placeholder="Auto-generated if left blank"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <InputGroup
                  label="Designation / Role"
                  name="designation"
                  value={formData.designation}
                  onChange={handleChange}
                  placeholder="e.g. Receptionist, Nurse"
                  icon={Briefcase}
                />
                <InputGroup
                  label="Specialization / Dept"
                  name="speciality"
                  value={formData.speciality}
                  onChange={handleChange}
                  placeholder="e.g. Pharmacy, General OPD"
                />
                <InputGroup
                  label="Experience"
                  name="experience"
                  value={formData.experience}
                  onChange={handleChange}
                  placeholder="e.g. 3 years"
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <InputGroup
                  label="Date of Joining"
                  name="joining_date"
                  type="date"
                  value={formData.joining_date}
                  onChange={handleChange}
                  icon={Calendar}
                />
                <InputGroup
                  label="Emergency Contact"
                  name="emergency_contact"
                  value={formData.emergency_contact}
                  onChange={handleChange}
                  placeholder="Family contact number & name"
                  icon={Phone}
                />
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                  <MapPin size={13} className="text-teal-600" /> Full Address
                </label>
                <textarea
                  name="address"
                  value={formData.address}
                  onChange={handleChange}
                  rows={2}
                  placeholder="Street address, city, state, pincode"
                  className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 text-sm outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-all placeholder:text-slate-300 resize-none"
                />
              </div>
            </div>
          )}

          {/* ==================== STEP 2: SHIFT & SALARY SETUP ==================== */}
          {step === 2 && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Shift Selection Card */}
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center">
                    <Clock size={16} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">Shift Assignment</h3>
                    <p className="text-xs text-slate-500">Assign a clinic shift to auto-track attendance and hours</p>
                  </div>
                </div>

                <div className="w-full">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-slate-600">Assigned Shift</label>
                    <select
                      name="shift_id"
                      value={formData.shift_id || ''}
                      onChange={handleShiftSelect}
                      className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-700 text-sm outline-none focus:ring-2 focus:ring-teal-500 transition-all"
                    >
                      <option value="">-- No Shift Assigned / Flexible --</option>
                      {shifts.map((s) => (
                        <option key={s._id} value={s._id}>
                          {s.shift_name} ({s.start_time || '--:--'} - {s.end_time || '--:--'})
                        </option>
                      ))}
                    </select>
                    {loadingShifts && (
                      <span className="text-[11px] text-teal-600">Loading clinic shifts...</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Compensation Card */}
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
                    <IndianRupee size={16} />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-800">Salary & Compensation</h3>
                    <p className="text-xs text-slate-500">Configure base salary, leave allowances, and deductions</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="flex flex-col gap-1">
                    <label className="text-xs font-semibold text-slate-600">Salary Type</label>
                    <select
                      name="salary_type"
                      value={formData.salary_type}
                      onChange={handleChange}
                      className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-700 text-sm outline-none focus:ring-2 focus:ring-teal-500 transition-all capitalize"
                    >
                      <option value="monthly">Monthly Fixed</option>
                      <option value="daily">Daily Wage</option>
                      <option value="hourly">Hourly Rate</option>
                    </select>
                  </div>

                  <InputGroup
                    label="Base Salary (₹)"
                    name="base_salary"
                    type="number"
                    min="0"
                    value={formData.base_salary}
                    onChange={handleChange}
                    placeholder="e.g. 15000"
                    icon={IndianRupee}
                  />

                  <InputGroup
                    label="Paid Leaves / Month"
                    name="paid_leaves_per_month"
                    type="number"
                    min="0"
                    value={formData.paid_leaves_per_month}
                    onChange={handleChange}
                    placeholder="1"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <InputGroup
                    label="Allowances (₹)"
                    name="allowances"
                    type="number"
                    min="0"
                    value={formData.allowances}
                    onChange={handleChange}
                    placeholder="0"
                  />
                  <InputGroup
                    label="Deductions (₹)"
                    name="deductions"
                    type="number"
                    min="0"
                    value={formData.deductions}
                    onChange={handleChange}
                    placeholder="0"
                  />
                </div>

                <div className="flex flex-col gap-1">
                  <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                    <FileText size={13} className="text-slate-400" /> Internal Notes & Terms
                  </label>
                  <textarea
                    name="notes"
                    value={formData.notes}
                    onChange={handleChange}
                    rows={2}
                    placeholder="Special terms, probation period, or remarks"
                    className="p-2.5 bg-white border border-slate-200 rounded-xl text-slate-700 text-sm outline-none focus:ring-2 focus:ring-teal-500 transition-all placeholder:text-slate-300 resize-none"
                  />
                </div>
              </div>
            </div>
          )}

          {/* ==================== STEP 3: CREDENTIALS & PERMISSIONS ==================== */}
          {step === 3 && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Account Status & Password */}
              <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-teal-100 text-teal-700 flex items-center justify-center">
                      <Lock size={16} />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-800">Account & Security</h3>
                      <p className="text-xs text-slate-500">Set staff login credentials and account status</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-slate-500">Status:</span>
                    <select
                      name="status"
                      value={formData.status}
                      onChange={handleChange}
                      className={`text-xs font-bold px-3 py-1.5 rounded-lg border outline-none ${
                        formData.status === 'active'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                      }`}
                    >
                      <option value="active">Active</option>
                      <option value="inactive">Inactive</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1 relative">
                    <label className="text-xs font-semibold text-slate-600">
                      {initialData ? 'New Password (Leave blank to keep)' : 'Staff Login Password'}
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        name="password"
                        value={formData.password}
                        onChange={handleChange}
                        placeholder={initialData ? '••••••••' : 'Enter login password'}
                        className="w-full p-2.5 pr-10 bg-white border border-slate-200 rounded-xl text-slate-700 text-sm outline-none focus:ring-2 focus:ring-teal-500 transition-all placeholder:text-slate-300"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <InputGroup
                    label="Confirm Password"
                    name="confirmPassword"
                    type={showPassword ? 'text' : 'password'}
                    value={formData.confirmPassword}
                    onChange={handleChange}
                    placeholder="Re-enter password"
                  />
                </div>
              </div>

              {/* System Permissions Grid */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Shield className="text-teal-600" size={18} />
                    <h3 className="text-sm font-bold text-slate-800">System Access Permissions</h3>
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={selectAllPermissions}
                      className="text-teal-600 hover:text-teal-800 font-semibold"
                    >
                      Select All
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={clearAllPermissions}
                      className="text-slate-500 hover:text-slate-700 font-medium"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {PERMISSION_OPTIONS.map((perm) => {
                    const isSelected = formData.permissions.includes(perm.id);
                    return (
                      <div
                        key={perm.id}
                        onClick={() => togglePermission(perm.id)}
                        className={`cursor-pointer p-3.5 rounded-xl border-2 transition-all duration-200 select-none flex items-start gap-3 ${
                          isSelected
                            ? 'bg-teal-50/70 border-teal-500 shadow-sm'
                            : 'bg-white border-slate-200/80 hover:border-teal-200 hover:bg-slate-50/50'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-md flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                            isSelected ? 'bg-teal-600 text-white' : 'bg-slate-200 text-slate-400'
                          }`}
                        >
                          <Check size={12} strokeWidth={3} />
                        </div>
                        <div className="min-w-0">
                          <p className={`text-xs font-bold ${isSelected ? 'text-teal-900' : 'text-slate-700'}`}>
                            {perm.label}
                          </p>
                          <p className="text-[11px] text-slate-400 mt-0.5 leading-snug line-clamp-2">
                            {perm.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

        </div>

        {/* --- Footer Navigation Actions --- */}
        <div className="p-4 px-6 border-t border-slate-100 bg-slate-50/70 flex justify-between items-center shrink-0">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              className="px-4 py-2.5 text-slate-600 hover:bg-slate-200 font-medium rounded-xl transition-all flex items-center gap-1.5 text-xs sm:text-sm"
            >
              <ArrowLeft size={16} /> Back
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-slate-500 hover:bg-slate-200 rounded-xl transition-colors text-xs sm:text-sm"
            >
              Cancel
            </button>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={step === 1 ? handleNextToStep2 : handleNextToStep3}
              className="px-6 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-medium rounded-xl shadow-md shadow-teal-200/50 transition-all flex items-center gap-1.5 text-xs sm:text-sm"
            >
              Next Step <ArrowRight size={16} />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              className="px-7 py-2.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl shadow-lg shadow-teal-200 transition-all flex items-center gap-2 text-xs sm:text-sm"
            >
              <Save size={16} /> {initialData ? 'Update Staff Member' : 'Save Staff Member'}
            </button>
          )}
        </div>

      </div>
    </div>
  );
};

const InputGroup = ({
  label,
  name,
  type = 'text',
  value,
  onChange,
  placeholder,
  icon: Icon,
  required = false,
  min,
  max,
  step,
}) => (
  <div className="flex flex-col gap-1">
    <label className="text-xs font-semibold text-slate-600 flex items-center gap-1.5">
      {Icon && <Icon size={13} className="text-teal-600" />}
      {label}
    </label>
    <input
      type={type}
      name={name}
      value={value ?? ''}
      onChange={onChange}
      placeholder={placeholder}
      required={required}
      min={min}
      max={max}
      step={step}
      className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 text-sm outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-all placeholder:text-slate-300"
    />
  </div>
);

export default AddStaffModal;
