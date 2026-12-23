import React, { useState, useMemo } from 'react';
import {
  Plus,
  Search,
  Mail,
  Phone,
  Eye,
  Edit3,
  Power,
  Briefcase,
  CalendarCheck,
  Clock,
  IndianRupee,
  RefreshCw,
  UserCheck,
  UserX,
  Users,
  CheckCircle2,
  XCircle,
  Filter,
  Layers
} from 'lucide-react';
import { Link } from 'react-router-dom';

const StaffList = ({
  staffData = [],
  shifts = [],
  loading = false,
  onAddClick,
  onViewClick,
  onEditClick,
  onToggleStatus,
  onRefresh,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'
  const [shiftFilter, setShiftFilter] = useState('all');

  // Stats computation
  const stats = useMemo(() => {
    const total = staffData.length;
    const active = staffData.filter((s) => s.status === 'active' || (!s.status && s.status !== 'inactive')).length;
    const inactive = staffData.filter((s) => s.status === 'inactive').length;
    const withShifts = staffData.filter((s) => s.shift_id || s.shift_name).length;
    return { total, active, inactive, withShifts };
  }, [staffData]);

  // Filtering
  const filteredStaff = useMemo(() => {
    return staffData.filter((staff) => {
      // 1. Status Filter
      const isStaffActive = staff.status === 'active' || (!staff.status && staff.status !== 'inactive');
      if (statusFilter === 'active' && !isStaffActive) return false;
      if (statusFilter === 'inactive' && isStaffActive) return false;

      // 2. Shift Filter
      if (shiftFilter !== 'all') {
        if (shiftFilter === 'none') {
          if (staff.shift_id || staff.shift_name) return false;
        } else if (staff.shift_id !== shiftFilter) {
          return false;
        }
      }

      // 3. Search Query
      if (searchTerm.trim()) {
        const query = searchTerm.toLowerCase();
        const nameMatch = (staff.name || staff.staff_name || '').toLowerCase().includes(query);
        const phoneMatch = (staff.phone || staff.mobile_number || '').toLowerCase().includes(query);
        const idMatch = (staff.staffId || staff.EmpID || '').toLowerCase().includes(query);
        const designationMatch = (staff.designation || '').toLowerCase().includes(query);
        const specialityMatch = (staff.speciality || staff.specialization || '').toLowerCase().includes(query);
        const emailMatch = (staff.email || '').toLowerCase().includes(query);

        return nameMatch || phoneMatch || idMatch || designationMatch || specialityMatch || emailMatch;
      }

      return true;
    });
  }, [staffData, statusFilter, shiftFilter, searchTerm]);

  const getInitials = (name) => {
    if (!name) return '??';
    return name
      .trim()
      .split(' ')
      .map((n) => n[0])
      .join('')
      .substring(0, 2)
      .toUpperCase();
  };

  const formatSalary = (amount, type) => {
    if (amount === undefined || amount === null || amount === '' || Number(amount) === 0) return null;
    const num = Number(amount);
    if (isNaN(num)) return null;
    const formatted = num.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
    const suffix = type === 'hourly' ? '/hr' : type === 'daily' ? '/d' : '/mo';
    return `${formatted} ${suffix}`;
  };

  return (
    <div className="bg-slate-50 min-h-screen p-3 sm:p-6 font-sans space-y-6">

      {/* --- HEADER --- */}
      <div className="max-w-7xl mx-auto bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">Staff Management</h1>
            <span className="text-xs font-bold px-2.5 py-0.5 bg-teal-100 text-teal-800 rounded-full">
              {stats.total} Total
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            Manage hospital & clinic employees, assign shifts, payroll settings, and permissions.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto flex-wrap">
          {onRefresh && (
            <button
              onClick={onRefresh}
              disabled={loading}
              className="p-2.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 border border-slate-200 rounded-xl transition-all"
              title="Refresh staff records"
            >
              <RefreshCw size={17} className={loading ? 'animate-spin text-teal-600' : ''} />
            </button>
          )}

          <Link
            to="/attendance"
            className="flex-1 md:flex-none bg-white hover:bg-teal-50 text-teal-700 border border-teal-300 px-4 py-2.5 rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 font-semibold text-xs sm:text-sm"
          >
            <CalendarCheck size={17} />
            <span>Staff Attendance</span>
          </Link>

          <Link
            to="/salary"
            className="flex-1 md:flex-none bg-white hover:bg-teal-50 text-teal-700 border border-teal-300 px-4 py-2.5 rounded-xl shadow-xs transition-all flex items-center justify-center gap-2 font-semibold text-xs sm:text-sm"
          >
            <IndianRupee size={17} />
            <span>Salary & Payroll</span>
          </Link>

          <button
            onClick={onAddClick}
            className="flex-1 md:flex-none bg-teal-600 hover:bg-teal-700 text-white px-5 py-2.5 rounded-xl shadow-md shadow-teal-200/60 transition-all flex items-center justify-center gap-2 font-bold text-xs sm:text-sm"
          >
            <Plus size={18} />
            <span>Add New Staff</span>
          </button>
        </div>
      </div>

      {/* --- METRICS OVERVIEW CARDS --- */}
      <div className="max-w-7xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Total Staff</p>
            <p className="text-2xl font-black text-slate-800 mt-0.5">{stats.total}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
            <Users size={20} />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Active Staff</p>
            <p className="text-2xl font-black text-emerald-600 mt-0.5">{stats.active}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <UserCheck size={20} />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Inactive Staff</p>
            <p className="text-2xl font-black text-amber-600 mt-0.5">{stats.inactive}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center">
            <UserX size={20} />
          </div>
        </div>

        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Shift Assigned</p>
            <p className="text-2xl font-black text-blue-600 mt-0.5">{stats.withShifts}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
            <Clock size={20} />
          </div>
        </div>
      </div>

      {/* --- SEARCH & FILTERS BAR --- */}
      <div className="max-w-7xl mx-auto bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by name, phone, ID, designation..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 text-xs sm:text-sm outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-all placeholder:text-slate-400"
          />
        </div>

        {/* Filters */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Status Tabs */}
          <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-semibold text-slate-600">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                statusFilter === 'all' ? 'bg-white text-teal-800 shadow-2xs font-bold' : 'hover:text-slate-800'
              }`}
            >
              All ({stats.total})
            </button>
            <button
              onClick={() => setStatusFilter('active')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                statusFilter === 'active' ? 'bg-white text-emerald-700 shadow-2xs font-bold' : 'hover:text-slate-800'
              }`}
            >
              Active ({stats.active})
            </button>
            <button
              onClick={() => setStatusFilter('inactive')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                statusFilter === 'inactive' ? 'bg-white text-amber-700 shadow-2xs font-bold' : 'hover:text-slate-800'
              }`}
            >
              Inactive ({stats.inactive})
            </button>
          </div>

          {/* Shift Dropdown Filter */}
          {shifts.length > 0 && (
            <select
              value={shiftFilter}
              onChange={(e) => setShiftFilter(e.target.value)}
              className="py-2 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-teal-500 transition-all"
            >
              <option value="all">All Shifts</option>
              {shifts.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.shift_name}
                </option>
              ))}
              <option value="none">No Shift</option>
            </select>
          )}
        </div>
      </div>

      {/* --- STAFF LIST TABLE / CARDS --- */}
      <div className="max-w-7xl mx-auto space-y-3">
        {/* Desktop Table Header */}
        <div className="hidden lg:grid grid-cols-12 gap-4 px-6 py-3 text-[11px] font-bold text-slate-400 uppercase tracking-wider bg-slate-200/50 rounded-xl border border-slate-200">
          <div className="col-span-4">Staff Member</div>
          <div className="col-span-3">Role & Shift</div>
          <div className="col-span-3">Contact & Compensation</div>
          <div className="col-span-1 text-center">Status</div>
          <div className="col-span-1 text-right">Actions</div>
        </div>

        {/* Loading Skeletons */}
        {loading && (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="bg-white p-5 rounded-2xl border border-slate-200 animate-pulse flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 bg-slate-200 rounded-xl" />
                  <div className="space-y-2">
                    <div className="w-36 h-4 bg-slate-200 rounded" />
                    <div className="w-24 h-3 bg-slate-100 rounded" />
                  </div>
                </div>
                <div className="w-28 h-6 bg-slate-200 rounded-full" />
              </div>
            ))}
          </div>
        )}

        {/* Staff Rows */}
        {!loading && filteredStaff.map((staff) => {
          const isActive = staff.status === 'active' || (!staff.status && staff.status !== 'inactive');
          const salaryText = formatSalary(staff.base_salary, staff.salary_type);
          const staffCode = staff.staffId || staff.EmpID;

          return (
            <div
              key={staff._id || staff.staffId || Math.random()}
              className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-teal-200 transition-all duration-200"
            >
              <div className="flex flex-col lg:grid lg:grid-cols-12 gap-4 items-start lg:items-center">

                {/* 1. Avatar & Name (Col 4) */}
                <div className="flex items-center gap-3.5 lg:col-span-4 w-full">
                  <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-teal-50 text-teal-700 border border-teal-200/60 flex items-center justify-center font-bold text-sm sm:text-base shrink-0 shadow-2xs">
                    {getInitials(staff.name || staff.staff_name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-slate-800 text-sm sm:text-base truncate">
                        {staff.name || staff.staff_name || 'Unnamed Staff'}
                      </h3>
                      {staffCode && (
                        <span className="text-[10px] font-mono px-2 py-0.5 bg-slate-100 text-slate-600 rounded-md border border-slate-200">
                          {staffCode}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {staff.designation || staff.speciality || 'General Staff'}
                    </p>
                  </div>
                </div>

                {/* 2. Role & Shift (Col 3) */}
                <div className="lg:col-span-3 flex flex-col gap-1 w-full">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {staff.shift_name || staff.shift_id ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-lg border border-blue-200/60">
                        <Clock size={11} /> {staff.shift_name || 'Assigned Shift'}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 bg-slate-50 px-2 py-0.5 rounded-lg border border-slate-200">
                        No shift assigned
                      </span>
                    )}
                  </div>

                  {staff.speciality && (
                    <span className="text-[11px] text-slate-500 truncate">
                      Dept: {staff.speciality}
                    </span>
                  )}
                </div>

                {/* 3. Contact & Compensation (Col 3) */}
                <div className="lg:col-span-3 flex flex-col gap-1 w-full">
                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <Phone size={13} className="text-teal-600 shrink-0" />
                    <a href={`tel:${staff.phone}`} className="hover:text-teal-700 font-medium">
                      {staff.phone || staff.mobile_number || '—'}
                    </a>
                  </div>

                  {staff.email && (
                    <div className="flex items-center gap-2 text-xs text-slate-500 truncate">
                      <Mail size={13} className="text-slate-400 shrink-0" />
                      <a href={`mailto:${staff.email}`} className="hover:text-teal-700 truncate">
                        {staff.email}
                      </a>
                    </div>
                  )}

                  {salaryText && (
                    <div className="text-[11px] font-semibold text-emerald-700 mt-0.5">
                      {salaryText}
                    </div>
                  )}
                </div>

                {/* 4. Status (Col 1) */}
                <div className="lg:col-span-1 flex lg:justify-center w-full lg:w-auto">
                  <span
                    className={`text-[11px] font-bold px-2.5 py-1 rounded-full border flex items-center gap-1.5 ${
                      isActive
                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                    {isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>

                {/* 5. Actions (Col 1) */}
                <div className="lg:col-span-1 flex items-center justify-end gap-1.5 w-full lg:w-auto pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                  <button
                    onClick={() => onViewClick(staff)}
                    className="p-2 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-xl transition-all"
                    title="View Staff Profile"
                  >
                    <Eye size={17} />
                  </button>

                  {onEditClick && (
                    <button
                      onClick={() => onEditClick(staff)}
                      className="p-2 text-slate-500 hover:text-teal-700 hover:bg-teal-50 rounded-xl transition-all"
                      title="Edit Staff Member"
                    >
                      <Edit3 size={17} />
                    </button>
                  )}

                  {onToggleStatus && (
                    <button
                      onClick={() => onToggleStatus(staff)}
                      className={`p-2 rounded-xl transition-all ${
                        isActive
                          ? 'text-slate-400 hover:text-amber-600 hover:bg-amber-50'
                          : 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50'
                      }`}
                      title={isActive ? 'Deactivate Staff' : 'Activate Staff'}
                    >
                      <Power size={17} />
                    </button>
                  )}
                </div>

              </div>
            </div>
          );
        })}

        {/* Empty State */}
        {!loading && filteredStaff.length === 0 && (
          <div className="text-center py-14 bg-white rounded-2xl border border-dashed border-slate-200 p-6 space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <Users size={24} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-700">No staff members found</h3>
              <p className="text-xs text-slate-400 mt-1">
                {searchTerm
                  ? `No results matching "${searchTerm}". Try adjusting your search query.`
                  : 'Get started by adding your first clinic staff member.'}
              </p>
            </div>
            <button
              onClick={onAddClick}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all"
            >
              <Plus size={15} /> Add Staff Member
            </button>
          </div>
        )}
      </div>

    </div>
  );
};

export default StaffList;
