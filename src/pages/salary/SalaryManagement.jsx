import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  IndianRupee,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Search,
  Download,
  RefreshCw,
  Users,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  TrendingUp,
  FileText,
  Sliders,
  Eye,
  CheckCircle2,
  AlertCircle,
  Briefcase,
  UserCheck,
  CalendarCheck,
  Filter,
  Layers,
  Sparkles
} from 'lucide-react';
import dayjs from 'dayjs';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import Swal from 'sweetalert2';
import { Link } from 'react-router-dom';
import { fetchPayrollSummary, getDoctorId } from '../../api/salaryApi';
import StaffPayslipModal from './StaffPayslipModal';

export default function SalaryManagement() {
  const [selectedMonth, setSelectedMonth] = useState(dayjs().format('YYYY-MM'));
  const [payrollData, setPayrollData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'
  const [modelFilter, setModelFilter] = useState('all'); // 'all' | 'monthly' | 'daily' | 'hourly'

  // Modal state
  const [selectedStaffSalary, setSelectedStaffSalary] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  const doctorId = useMemo(() => getDoctorId(), []);

  // Fetch Payroll Summary from backend
  const loadPayroll = useCallback(async (isSilent = false) => {
    if (!doctorId) {
      console.warn('Doctor ID not found in cookies.');
      setLoading(false);
      return;
    }

    if (!isSilent) setLoading(true);
    else setRefreshing(true);

    try {
      const res = await fetchPayrollSummary(doctorId, {
        month: selectedMonth,
      });

      if (res && res.success) {
        setPayrollData(res);
      } else {
        setPayrollData(null);
      }
    } catch (err) {
      console.error('Failed to load payroll summary:', err);
      Swal.fire({
        icon: 'error',
        title: 'Error Loading Payroll',
        text: err.response?.data?.error || err.message || 'Could not fetch salary data.',
        confirmButtonColor: '#0d9488',
      });
      setPayrollData(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [doctorId, selectedMonth]);

  useEffect(() => {
    loadPayroll();
  }, [loadPayroll]);

  // Month Navigation
  const handlePrevMonth = () => {
    setSelectedMonth((prev) => dayjs(prev, 'YYYY-MM').subtract(1, 'month').format('YYYY-MM'));
  };

  const handleNextMonth = () => {
    setSelectedMonth((prev) => dayjs(prev, 'YYYY-MM').add(1, 'month').format('YYYY-MM'));
  };

  const handleCurrentMonth = () => {
    setSelectedMonth(dayjs().format('YYYY-MM'));
  };

  const isCurrentMonth = useMemo(() => {
    return selectedMonth === dayjs().format('YYYY-MM');
  }, [selectedMonth]);

  // Currency Formatter
  const formatCurrency = (val) => {
    if (val === undefined || val === null || val === '') return '₹0';
    const num = Number(val);
    if (isNaN(num)) return val;
    return num.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
  };

  // Duration Formatter (decimal hours -> "00h 00m")
  const formatDuration = (decimalHours) => {
    const num = Number(decimalHours);
    if (isNaN(num) || num <= 0) return '00h 00m';
    const totalMins = Math.round(num * 60);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
  };

  // Staff Initials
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

  // Filtered staff list
  const filteredSalaries = useMemo(() => {
    if (!payrollData || !Array.isArray(payrollData.staff_salaries)) return [];

    return payrollData.staff_salaries.filter((staff) => {
      // 1. Status Filter
      if (statusFilter !== 'all') {
        const isStaffActive = staff.status === 'active' || (!staff.status && staff.status !== 'inactive');
        if (statusFilter === 'active' && !isStaffActive) return false;
        if (statusFilter === 'inactive' && isStaffActive) return false;
      }

      // 2. Model Filter
      if (modelFilter !== 'all') {
        const model = (staff.salary_config?.salary_type || 'monthly').toLowerCase();
        if (model !== modelFilter) return false;
      }

      // 3. Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const nameMatch = (staff.staff_name || '').toLowerCase().includes(q);
        const idMatch = (staff.staffId || '').toLowerCase().includes(q);
        const desigMatch = (staff.designation || '').toLowerCase().includes(q);
        return nameMatch || idMatch || desigMatch;
      }

      return true;
    });
  }, [payrollData, statusFilter, modelFilter, searchQuery]);

  // Open Payslip Modal
  const handleOpenPayslip = (staffSalary) => {
    setSelectedStaffSalary(staffSalary);
    setIsModalOpen(true);
  };

  // Update a single staff's simulated data in the list
  const handleSalaryUpdated = (updatedItem) => {
    if (!updatedItem || !payrollData) return;
    setPayrollData((prev) => {
      if (!prev || !prev.staff_salaries) return prev;
      return {
        ...prev,
        staff_salaries: prev.staff_salaries.map((s) =>
          s.staff_id === updatedItem.staff_id ? updatedItem : s
        ),
      };
    });
  };

  // Export Full Payroll to Excel
  const handleExportPayrollExcel = () => {
    if (!filteredSalaries || filteredSalaries.length === 0) {
      Swal.fire('No Data', 'No salary records to export for this month.', 'info');
      return;
    }

    const exportRows = filteredSalaries.map((s, idx) => ({
      'S.No': idx + 1,
      'Staff Name': s.staff_name,
      'Employee Code': s.staffId || '—',
      Designation: s.designation || '—',
      Status: s.status || 'active',
      'Salary Model': s.salary_config?.salary_type || 'monthly',
      'Base Salary (INR)': s.salary_config?.base_salary || 0,
      'Per Day Rate (INR)': s.payroll?.per_day_rate || 0,
      'Present Days': s.attendance_summary?.present_days || 0,
      'Paid Leaves': s.attendance_summary?.paid_leaves || 0,
      'Payable Days': s.attendance_summary?.payable_days || 0,
      'Unpaid Days': s.attendance_summary?.unpaid_days || 0,
      'Actual Hours': formatDuration(s.attendance_summary?.total_actual_hours),
      'Effective Hours': formatDuration(s.attendance_summary?.total_effective_hours),
      'Gross Earned (INR)': s.payroll?.gross_earned || 0,
      'Absent Deductions (INR)': s.payroll?.absent_deduction || 0,
      'Allowances (INR)': s.payroll?.allowances || 0,
      'Other Deductions (INR)': s.payroll?.deductions || 0,
      'Net Salary Payable (INR)': s.payroll?.net_salary || 0,
      'Till-Date Earned (INR)': s.till_date?.net_salary || s.till_date?.earned_salary || 0,
    }));

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `Payroll ${selectedMonth}`);
    const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const data = new Blob([excelBuffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    saveAs(data, `Clinic_Payroll_${selectedMonth}.xlsx`);
  };

  const summary = payrollData?.summary || {};

  return (
    <div className="bg-slate-50 min-h-screen p-3 sm:p-6 font-sans space-y-6">

      {/* --- HEADER --- */}
      <div className="max-w-7xl mx-auto bg-white p-5 sm:p-6 rounded-2xl shadow-sm border border-slate-200/80 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center font-black text-lg shadow-sm">
              ₹
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-800 tracking-tight">Salary & Payroll</h1>
              <p className="text-xs sm:text-sm text-slate-500">
                Staff salary calculation, shift-based hours tracking, deductions & monthly payslips.
              </p>
            </div>
          </div>
        </div>

        {/* Month Selector & Controls */}
        <div className="flex items-center gap-2 flex-wrap w-full md:w-auto">
          {/* Month Stepper */}
          <div className="flex items-center bg-slate-100 p-1 rounded-xl border border-slate-200">
            <button
              onClick={handlePrevMonth}
              className="p-1.5 hover:bg-white rounded-lg transition-all text-slate-600"
              title="Previous Month"
            >
              <ChevronLeft size={18} />
            </button>

            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-2 py-1 bg-transparent font-bold text-slate-700 text-xs sm:text-sm outline-none cursor-pointer"
            />

            <button
              onClick={handleNextMonth}
              className="p-1.5 hover:bg-white rounded-lg transition-all text-slate-600"
              title="Next Month"
            >
              <ChevronRight size={18} />
            </button>
          </div>

          {!isCurrentMonth && (
            <button
              onClick={handleCurrentMonth}
              className="px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-all"
            >
              Current Month
            </button>
          )}

          <button
            onClick={() => loadPayroll(true)}
            disabled={loading || refreshing}
            className="p-2.5 text-slate-500 hover:text-teal-700 hover:bg-teal-50 border border-slate-200 rounded-xl transition-all"
            title="Refresh Payroll"
          >
            <RefreshCw size={17} className={refreshing ? 'animate-spin text-teal-600' : ''} />
          </button>

          <button
            onClick={handleExportPayrollExcel}
            className="px-4 py-2.5 bg-white hover:bg-teal-50 text-teal-700 border border-teal-300 rounded-xl shadow-xs transition-all flex items-center gap-1.5 font-bold text-xs sm:text-sm"
          >
            <Download size={16} /> Export Payroll
          </button>
        </div>
      </div>

      {/* --- OVERVIEW METRICS CARDS --- */}
      <div className="max-w-7xl mx-auto grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        {/* Net Payroll Card */}
        <div className="col-span-2 sm:col-span-1 bg-gradient-to-br from-teal-700 to-emerald-900 text-white p-5 rounded-2xl shadow-md space-y-1">
          <p className="text-[11px] font-bold text-teal-200 uppercase tracking-wider">Total Net Payroll</p>
          <p className="text-2xl sm:text-3xl font-black tracking-tight">{formatCurrency(summary.total_payroll_amount)}</p>
          <p className="text-[11px] text-teal-100/80">Month of {payrollData?.month_label || selectedMonth}</p>
        </div>

        {/* Total Gross Earned */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Gross Earned</p>
            <span className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
              <TrendingUp size={15} />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-black text-slate-800">{formatCurrency(summary.total_gross_earned)}</p>
          <p className="text-[11px] text-slate-400">Before allowances & deductions</p>
        </div>

        {/* Allowances */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Allowances</p>
            <span className="p-1.5 rounded-lg bg-blue-50 text-blue-700">
              <ArrowUpRight size={15} />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-black text-blue-700">+{formatCurrency(summary.total_allowances)}</p>
          <p className="text-[11px] text-slate-400">Special clinic bonuses</p>
        </div>

        {/* Total Deductions */}
        <div className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Deductions</p>
            <span className="p-1.5 rounded-lg bg-red-50 text-red-600">
              <ArrowDownRight size={15} />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-black text-red-600">-{formatCurrency(summary.total_deductions)}</p>
          <p className="text-[11px] text-slate-400">Other clinic deductions</p>
        </div>

        {/* Total Working Hours */}
        <div className="col-span-2 sm:col-span-1 bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-2xs space-y-1">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">Working Hours</p>
            <span className="p-1.5 rounded-lg bg-purple-50 text-purple-700">
              <Clock size={15} />
            </span>
          </div>
          <p className="text-xl sm:text-2xl font-black text-purple-700">{formatDuration(summary.total_hours_worked)}</p>
          <p className="text-[11px] text-slate-400">Across {summary.total_staff_count || 0} staff members</p>
        </div>
      </div>

      {/* --- SEARCH & FILTERS TOOLBAR --- */}
      <div className="max-w-7xl mx-auto bg-white p-4 rounded-2xl border border-slate-200/80 shadow-2xs flex flex-col md:flex-row justify-between items-stretch md:items-center gap-3">
        {/* Search */}
        <div className="relative flex-1 max-w-md">
          <Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search staff by name, employee code, designation..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-xl text-slate-700 text-xs sm:text-sm outline-none focus:ring-2 focus:ring-teal-500 focus:bg-white transition-all placeholder:text-slate-400"
          />
        </div>

        {/* Filter controls */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Status Tabs */}
          <div className="flex bg-slate-100 p-1 rounded-xl text-xs font-semibold text-slate-600">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                statusFilter === 'all' ? 'bg-white text-teal-800 shadow-2xs font-bold' : 'hover:text-slate-800'
              }`}
            >
              All
            </button>
            <button
              onClick={() => setStatusFilter('active')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                statusFilter === 'active' ? 'bg-white text-emerald-700 shadow-2xs font-bold' : 'hover:text-slate-800'
              }`}
            >
              Active
            </button>
            <button
              onClick={() => setStatusFilter('inactive')}
              className={`px-3 py-1.5 rounded-lg transition-all ${
                statusFilter === 'inactive' ? 'bg-white text-amber-700 shadow-2xs font-bold' : 'hover:text-slate-800'
              }`}
            >
              Inactive
            </button>
          </div>

          {/* Salary Model Dropdown */}
          <select
            value={modelFilter}
            onChange={(e) => setModelFilter(e.target.value)}
            className="py-2 px-3 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-700 outline-none focus:ring-2 focus:ring-teal-500 transition-all capitalize"
          >
            <option value="all">All Models</option>
            <option value="monthly">Monthly Fixed</option>
            <option value="daily">Daily Wage</option>
            <option value="hourly">Hourly Rate</option>
          </select>

          {/* Cross links */}
          <Link
            to="/attendance"
            className="px-3 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-50 rounded-xl border border-teal-200 flex items-center gap-1.5 transition-all"
          >
            <CalendarCheck size={14} /> Attendance
          </Link>
          <Link
            to="/staff"
            className="px-3 py-2 text-xs font-semibold text-teal-700 hover:bg-teal-50 rounded-xl border border-teal-200 flex items-center gap-1.5 transition-all"
          >
            <Users size={14} /> Staff
          </Link>
        </div>
      </div>

      {/* --- STAFF PAYROLL TABLE --- */}
      <div className="max-w-7xl mx-auto space-y-3">
        {/* Desktop Table Header */}
        <div className="hidden lg:grid grid-cols-12 gap-3 px-6 py-3 text-[11px] font-bold text-slate-400 uppercase tracking-wider bg-slate-200/50 rounded-xl border border-slate-200">
          <div className="col-span-3">Staff Member</div>
          <div className="col-span-2">Salary Config</div>
          <div className="col-span-2">Attendance & Hours</div>
          <div className="col-span-2">Deductions</div>
          <div className="col-span-2 text-right">Net Payable Salary</div>
          <div className="col-span-1 text-center">Action</div>
        </div>

        {/* Loading Skeletons */}
        {loading && (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="bg-white p-5 rounded-2xl border border-slate-200 animate-pulse flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <div className="w-11 h-11 bg-slate-200 rounded-xl" />
                  <div className="space-y-2">
                    <div className="w-36 h-4 bg-slate-200 rounded" />
                    <div className="w-24 h-3 bg-slate-100 rounded" />
                  </div>
                </div>
                <div className="w-32 h-6 bg-slate-200 rounded-full" />
              </div>
            ))}
          </div>
        )}

        {/* Staff Rows */}
        {!loading && filteredSalaries.map((staff) => {
          const cfg = staff.salary_config || {};
          const att = staff.attendance_summary || {};
          const pay = staff.payroll || {};
          const till = staff.till_date || {};
          const isActive = staff.status === 'active';

          return (
            <div
              key={staff.staff_id || Math.random()}
              className="bg-white p-4 sm:p-5 rounded-2xl border border-slate-200/80 shadow-2xs hover:shadow-md hover:border-teal-200 transition-all duration-200"
            >
              <div className="flex flex-col lg:grid lg:grid-cols-12 gap-4 items-start lg:items-center">

                {/* 1. Staff Info (Col 3) */}
                <div className="flex items-center gap-3.5 lg:col-span-3 w-full">
                  <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-700 border border-teal-200/60 flex items-center justify-center font-bold text-sm shrink-0 shadow-2xs">
                    {getInitials(staff.staff_name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-bold text-slate-800 text-sm sm:text-base truncate">
                        {staff.staff_name}
                      </h3>
                      {staff.staffId && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 bg-slate-100 text-slate-600 rounded border border-slate-200">
                          #{staff.staffId}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5 truncate flex items-center gap-1.5">
                      <span>{staff.designation || 'Staff'}</span>
                      <span className="text-slate-300">•</span>
                      <span className={`text-[10px] font-bold ${isActive ? 'text-emerald-600' : 'text-amber-600'}`}>
                        {isActive ? 'Active' : 'Inactive'}
                      </span>
                    </p>
                  </div>
                </div>

                {/* 2. Salary Config (Col 2) */}
                <div className="lg:col-span-2 flex flex-col gap-0.5 w-full">
                  <div className="text-xs font-bold text-slate-800">
                    {formatCurrency(cfg.base_salary)}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500 flex-wrap">
                    <span className="px-1.5 py-0.2 bg-slate-100 text-slate-700 rounded text-[10px] font-semibold uppercase">
                      {cfg.salary_type || 'Monthly'}
                    </span>
                    <span>Rate: {formatCurrency(pay.per_day_rate)}/d</span>
                  </div>
                </div>

                {/* 3. Attendance & Hours (Col 2) */}
                <div className="lg:col-span-2 flex flex-col gap-1 w-full">
                  <div className="flex items-center gap-1.5 text-xs text-slate-700 flex-wrap">
                    <span className="font-bold text-teal-700">{att.payable_days || 0}</span>
                    <span className="text-slate-400">payable days</span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px] text-slate-500 flex-wrap">
                    <span>Present: <b>{att.present_days || 0}</b></span>
                    <span>•</span>
                    <span>Leaves: <b>{att.paid_leaves || 0}</b></span>
                    <span>•</span>
                    <span>Hours: <b>{formatDuration(att.total_actual_hours)}</b></span>
                  </div>
                </div>

                {/* 4. Deductions (Col 2) */}
                <div className="lg:col-span-2 flex flex-col gap-0.5 w-full">
                  <div className="text-xs font-semibold text-red-600">
                    -{formatCurrency((pay.absent_deduction || 0) + (pay.deductions || 0))}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    Absent: {formatCurrency(pay.absent_deduction || 0)} | Allow: +{formatCurrency(pay.allowances || 0)}
                  </p>
                </div>

                {/* 5. Net Payable Salary (Col 2) */}
                <div className="lg:col-span-2 flex flex-col items-start lg:items-end w-full">
                  <div className="text-base sm:text-lg font-black text-emerald-700">
                    {formatCurrency(pay.net_salary)}
                  </div>
                  {isCurrentMonth && (
                    <span className="text-[10px] text-teal-600 font-semibold bg-teal-50 px-2 py-0.5 rounded-full border border-teal-100">
                      Till date: {formatCurrency(till.net_salary || till.earned_salary)}
                    </span>
                  )}
                </div>

                {/* 6. Action Button (Col 1) */}
                <div className="lg:col-span-1 flex items-center justify-end gap-1.5 w-full lg:w-auto pt-2 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                  <button
                    onClick={() => handleOpenPayslip(staff)}
                    className="p-2 text-teal-700 hover:bg-teal-50 border border-teal-200/80 rounded-xl transition-all shadow-2xs flex items-center gap-1"
                    title="View Full Payslip & Breakdown"
                  >
                    <Eye size={16} />
                    <span className="lg:hidden text-xs font-bold">View Payslip</span>
                  </button>
                </div>

              </div>
            </div>
          );
        })}

        {/* Empty State */}
        {!loading && filteredSalaries.length === 0 && (
          <div className="text-center py-16 bg-white rounded-2xl border border-dashed border-slate-200 p-6 space-y-3">
            <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <IndianRupee size={24} />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-700">No salary records found</h3>
              <p className="text-xs text-slate-400 mt-1">
                {searchQuery
                  ? `No staff matching "${searchQuery}". Try a different search.`
                  : `No staff attendance or salary records recorded for ${payrollData?.month_label || selectedMonth}.`}
              </p>
            </div>
            <Link
              to="/attendance"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all"
            >
              <CalendarCheck size={15} /> Check Attendance Records
            </Link>
          </div>
        )}
      </div>

      {/* --- STAFF PAYSLIP & BREAKDOWN MODAL --- */}
      <StaffPayslipModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        staffSalary={selectedStaffSalary}
        doctorId={doctorId}
        onSalaryUpdated={handleSalaryUpdated}
      />

    </div>
  );
}
