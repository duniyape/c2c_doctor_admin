import React from 'react';
import {
  X,
  Mail,
  Phone,
  MapPin,
  Briefcase,
  User,
  Shield,
  Edit3,
  Calendar,
  Stethoscope,
  Hash,
  Clock,
  IndianRupee,
  CheckCircle2,
  AlertCircle,
  FileText,
  Key,
  Layers,
  Power
} from 'lucide-react';

const ViewStaffModal = ({
  isOpen,
  onClose,
  staff,
  onEditDetails,
  onToggleStatus,
}) => {
  if (!isOpen || !staff) return null;

  const isActive = staff.status === 'active';

  const formatSalary = (amount, type) => {
    if (amount === undefined || amount === null || amount === '') return '—';
    const num = Number(amount);
    if (isNaN(num)) return amount;
    const formatted = num.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
    const suffix = type === 'hourly' ? '/ hr' : type === 'daily' ? '/ day' : '/ month';
    return `${formatted} ${suffix}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3 sm:p-4 animate-in fade-in zoom-in duration-200">
      <div className="bg-white w-full max-w-4xl max-h-[92vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col border border-slate-100">

        {/* --- 1. HEADER --- */}
        <div className="flex justify-between items-center p-5 sm:p-6 border-b border-slate-100 bg-slate-50/70 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold text-lg shadow-md shadow-teal-200/50">
              {staff.name ? staff.name.charAt(0).toUpperCase() : 'S'}
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg sm:text-xl font-bold text-slate-800">{staff.name || 'Unnamed Staff'}</h2>
                <span
                  className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                    isActive
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-amber-50 text-amber-700 border-amber-200'
                  }`}
                >
                  {isActive ? '● Active' : '○ Inactive'}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-2">
                <span>{staff.designation || staff.speciality || 'Clinic Staff'}</span>
                <span className="text-slate-300">•</span>
                <span className="font-mono text-slate-600">ID: {staff.staffId || staff.EmpID || '—'}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-full transition-colors"
          >
            <X size={20} />
          </button>
        </div>

        {/* --- 2. SCROLLABLE CONTENT --- */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">

          {/* Quick Metrics Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <MetricCard
              label="Assigned Shift"
              value={staff.shift_name || (staff.shift_id ? 'Shift Assigned' : 'Flexible / None')}
              sub={staff.shift_name ? 'Clinic Shift' : 'Flexible Timing'}
              icon={Clock}
              color="teal"
            />
            <MetricCard
              label="Base Salary"
              value={formatSalary(staff.base_salary, staff.salary_type)}
              sub={staff.salary_type ? `${staff.salary_type.toUpperCase()} Basis` : 'Monthly Basis'}
              icon={IndianRupee}
              color="emerald"
            />
            <MetricCard
              label="Paid Leaves"
              value={`${staff.paid_leaves_per_month ?? 1} Day(s)`}
              sub="per month"
              icon={Calendar}
              color="blue"
            />
            <MetricCard
              label="Permissions"
              value={`${staff.permissions?.length || 0} Modules`}
              sub="System Access"
              icon={Shield}
              color="indigo"
            />
          </div>

          {/* Main Info Columns */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">

            {/* Column 1: Contact & Personal */}
            <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-5 space-y-3">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 pb-2">
                <User size={14} className="text-teal-600" /> Contact & Personal Details
              </h3>
              <InfoRow label="Phone Number" value={staff.phone || staff.mobile_number} icon={Phone} isPhone />
              <InfoRow label="Email Address" value={staff.email} icon={Mail} isEmail />
              <InfoRow label="Emergency Contact" value={staff.emergency_contact} icon={Phone} />
              <InfoRow label="Full Address" value={staff.address} icon={MapPin} />
            </div>

            {/* Column 2: Professional & Payroll */}
            <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-5 space-y-3">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 pb-2">
                <Briefcase size={14} className="text-teal-600" /> Professional & Payroll Info
              </h3>
              <InfoRow label="Designation" value={staff.designation} icon={Briefcase} />
              <InfoRow label="Specialization" value={staff.specialization || staff.speciality} icon={Stethoscope} />
              <InfoRow label="Experience" value={staff.experience} icon={Calendar} />
              <InfoRow label="Date of Joining" value={staff.joining_date ? String(staff.joining_date).substring(0, 10) : '—'} icon={Calendar} />
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/60">
                <div>
                  <span className="text-[11px] text-slate-400">Allowances</span>
                  <p className="text-xs font-semibold text-slate-700">₹{staff.allowances || 0}</p>
                </div>
                <div>
                  <span className="text-[11px] text-slate-400">Deductions</span>
                  <p className="text-xs font-semibold text-slate-700">₹{staff.deductions || 0}</p>
                </div>
              </div>
            </div>

          </div>

          {/* System Credentials & WhatsApp */}
          {(staff.phonenumberID || staff.accessToken) && (
            <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-5 space-y-3">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5 border-b border-slate-200 pb-2">
                <Key size={14} className="text-teal-600" /> System & WhatsApp Credentials
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <InfoRow label="Phone Number ID" value={staff.phonenumberID} icon={Hash} />
                <InfoRow label="Access Token" value={staff.accessToken ? '••••••••••••••••••••••••••••' : 'Not configured'} icon={Key} />
              </div>
            </div>
          )}

          {/* Active Permissions */}
          <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Shield size={14} className="text-teal-600" /> Active System Permissions
              </h3>
              <span className="text-xs font-bold text-teal-700 bg-teal-100/70 px-2 py-0.5 rounded-full">
                {staff.permissions?.length || 0} active
              </span>
            </div>

            {staff.permissions && staff.permissions.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {staff.permissions.map((perm, idx) => (
                  <span
                    key={idx}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 shadow-2xs"
                  >
                    <CheckCircle2 size={13} className="text-teal-600" />
                    {perm}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400 italic">No specific permissions granted yet.</p>
            )}
          </div>

          {/* Internal Notes */}
          {staff.notes && (
            <div className="bg-amber-50/50 border border-amber-200/60 rounded-2xl p-4 space-y-1.5">
              <h4 className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
                <FileText size={13} /> Internal Notes & Terms
              </h4>
              <p className="text-xs text-amber-900 leading-relaxed whitespace-pre-wrap">{staff.notes}</p>
            </div>
          )}

        </div>

        {/* --- 3. FOOTER ACTIONS --- */}
        <div className="p-4 sm:p-5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-3 shrink-0">
          {/* Status Toggle Button */}
          {onToggleStatus && (
            <button
              type="button"
              onClick={() => onToggleStatus(staff)}
              className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-1.5 border ${
                isActive
                  ? 'bg-amber-50 text-amber-700 border-amber-200 hover:bg-amber-100'
                  : 'bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100'
              }`}
            >
              <Power size={15} />
              <span>{isActive ? 'Mark Inactive' : 'Mark Active'}</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-slate-500 hover:bg-slate-200 rounded-xl transition-colors text-xs sm:text-sm"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => onEditDetails(staff)}
              className="px-5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-bold rounded-xl shadow-md shadow-teal-200/50 transition-all flex items-center gap-1.5"
            >
              <Edit3 size={15} /> Edit Staff Member
            </button>
          </div>
        </div>

      </div>
    </div>
  );
};

const MetricCard = ({ label, value, sub, icon: Icon, color = 'teal' }) => {
  const colorMap = {
    teal: 'bg-teal-50 text-teal-700 border-teal-100',
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-100',
    blue: 'bg-blue-50 text-blue-700 border-blue-100',
    indigo: 'bg-indigo-50 text-indigo-700 border-indigo-100',
  };

  return (
    <div className="bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-slate-400">{label}</span>
        <div className={`p-1.5 rounded-lg border ${colorMap[color] || colorMap.teal}`}>
          <Icon size={14} />
        </div>
      </div>
      <p className="text-sm font-bold text-slate-800 truncate" title={value}>{value || '—'}</p>
      {sub && <p className="text-[10px] text-slate-400 truncate">{sub}</p>}
    </div>
  );
};

const InfoRow = ({ label, value, icon: Icon, isPhone, isEmail }) => (
  <div className="flex flex-col gap-0.5">
    <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1">
      {Icon && <Icon size={11} className="text-teal-600" />} {label}
    </span>
    {isPhone && value ? (
      <a href={`tel:${value}`} className="text-xs font-semibold text-teal-700 hover:underline">
        {value}
      </a>
    ) : isEmail && value ? (
      <a href={`mailto:${value}`} className="text-xs font-semibold text-teal-700 hover:underline truncate">
        {value}
      </a>
    ) : (
      <p className="text-xs font-semibold text-slate-700 break-words">{value || '—'}</p>
    )}
  </div>
);

export default ViewStaffModal;
