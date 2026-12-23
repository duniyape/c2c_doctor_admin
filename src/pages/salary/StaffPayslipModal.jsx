import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Printer,
  Download,
  IndianRupee,
  Calendar,
  Clock,
  Shield,
  CheckCircle2,
  AlertTriangle,
  FileText,
  User,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Info,
  Layers,
  ArrowRight
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import Swal from 'sweetalert2';

const StaffPayslipModal = ({
  isOpen,
  onClose,
  staffSalary,
  doctorId,
  onSalaryUpdated,
}) => {
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'daily'
  const [currentSalary, setCurrentSalary] = useState(null);

  useEffect(() => {
    if (staffSalary) {
      setCurrentSalary(staffSalary);
      setActiveTab('overview');
    }
  }, [staffSalary]);

  if (!isOpen || !currentSalary) return null;

  const {
    staff_name,
    staffId,
    designation,
    status,
    month,
    month_label,
    is_current_month,
    calendar = {},
    salary_config = {},
    attendance_summary = {},
    payroll = {},
    till_date = {},
    daily_breakdown = [],
  } = currentSalary;

  const formatCurrency = (val) => {
    if (val === undefined || val === null || val === '') return '₹0';
    const num = Number(val);
    if (isNaN(num)) return val;
    return num.toLocaleString('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
  };

  const formatDuration = (decimalHours) => {
    const num = Number(decimalHours);
    if (isNaN(num) || num <= 0) return '00h 00m';
    const totalMins = Math.round(num * 60);
    const hrs = Math.floor(totalMins / 60);
    const mins = totalMins % 60;
    return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
  };

  // Print Payslip
  const handlePrint = () => {
    window.print();
  };

  // Export Day-by-Day Breakdown to Excel
  const handleExportBreakdownExcel = () => {
    if (!daily_breakdown || daily_breakdown.length === 0) {
      Swal.fire('No Data', 'No daily breakdown records available for this month.', 'info');
      return;
    }

    const exportRows = daily_breakdown.map((row) => ({
      Day: row.day,
      Date: row.date || '—',
      Status: row.status,
      Type: row.type,
      'Shift Name': row.shift_name || '—',
      'Shift Hours': formatDuration(row.shift_hours),
      'Check In': row.check_in || '—',
      'Check Out': row.check_out || '—',
      'Actual Hours': formatDuration(row.actual_hours),
      'Effective Hours': formatDuration(row.effective_hours),
      'Day Fraction': row.day_fraction ?? 0,
      'Earned Amount (INR)': row.earned_amount ?? 0,
      'Deduction (INR)': row.deduction ?? 0,
    }));

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Daily Breakdown');
    const buffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    const cleanStaffName = (staff_name || 'Staff').replace(/[^a-zA-Z0-9]/g, '_');
    saveAs(blob, `Salary_Breakdown_${cleanStaffName}_${month}.xlsx`);
  };

  const getStatusBadge = (statusKey) => {
    switch (statusKey) {
      case 'present':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">Present</span>;
      case 'official_duty':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800">Duty</span>;
      case 'leave':
      case 'paid_leave':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-teal-100 text-teal-800">Paid Leave</span>;
      case 'unpaid_leave':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">Unpaid Leave</span>;
      case 'upcoming':
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-500">Upcoming</span>;
      default:
        return <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-700">Absent</span>;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-2 sm:p-4 animate-in fade-in zoom-in duration-200">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] overflow-hidden flex flex-col border border-slate-100">

        {/* --- HEADER --- */}
        <div className="p-5 sm:p-6 border-b border-slate-100 bg-slate-50/80 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 shrink-0">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="w-8 h-8 rounded-lg bg-teal-600 text-white flex items-center justify-center font-bold text-sm shadow-sm">
                ₹
              </span>
              <h2 className="text-xl font-black text-slate-800 tracking-tight">Staff Salary Statement</h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-teal-100 text-teal-800 border border-teal-200">
                {month_label || month}
              </span>
              {is_current_month && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> Current Month
                </span>
              )}
            </div>

            <p className="text-xs text-slate-500 mt-1 flex items-center gap-2 flex-wrap">
              <span className="font-bold text-slate-700">{staff_name}</span>
              {staffId && <span className="font-mono bg-slate-200/70 px-1.5 py-0.2 rounded text-[11px]">#{staffId}</span>}
              <span>•</span>
              <span>{designation || 'Clinic Staff'}</span>
              <span>•</span>
              <span className="capitalize">{salary_config.salary_type || 'Monthly'} Model</span>
            </p>
          </div>

          <div className="flex items-center gap-2 self-end sm:self-center">
            <button
              onClick={handlePrint}
              className="p-2 text-slate-600 hover:text-teal-700 hover:bg-slate-200/60 rounded-xl transition-all"
              title="Print Payslip"
            >
              <Printer size={18} />
            </button>
            <button
              onClick={handleExportBreakdownExcel}
              className="p-2 text-slate-600 hover:text-teal-700 hover:bg-slate-200/60 rounded-xl transition-all"
              title="Export Breakdown to Excel"
            >
              <Download size={18} />
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-full transition-colors"
            >
              <X size={20} />
            </button>
          </div>
        </div>

        {/* --- NAVIGATION TABS --- */}
        <div className="flex px-6 border-b border-slate-100 bg-white text-xs font-semibold gap-6 shrink-0">
          <button
            onClick={() => setActiveTab('overview')}
            className={`py-3 border-b-2 transition-all flex items-center gap-1.5 ${activeTab === 'overview'
                ? 'border-teal-600 text-teal-700 font-bold'
                : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
          >
            <FileText size={15} /> Payslip Overview
          </button>
          <button
            onClick={() => setActiveTab('daily')}
            className={`py-3 border-b-2 transition-all flex items-center gap-1.5 ${activeTab === 'daily'
                ? 'border-teal-600 text-teal-700 font-bold'
                : 'border-transparent text-slate-400 hover:text-slate-600'
              }`}
          >
            <Calendar size={15} /> Daily Attendance & Pay Breakdown
          </button>
        </div>

        {/* --- BODY CONTENT --- */}
        <div className="overflow-y-auto p-5 sm:p-6 flex-1 bg-white space-y-6">

          {/* ========================================================= */}
          {/* TAB 1: OVERVIEW & PAYSLIP BREAKDOWN                      */}
          {/* ========================================================= */}
          {activeTab === 'overview' && (
            <div className="space-y-6 animate-in fade-in duration-200">

              {/* Net Payable Highlight Banner */}
              <div className="bg-gradient-to-r from-teal-700 via-teal-800 to-emerald-900 rounded-2xl p-6 text-white shadow-lg flex flex-col md:flex-row justify-between items-start md:items-center gap-6">
                <div>
                  <span className="text-teal-200 text-xs font-bold uppercase tracking-wider">Net Payable Salary</span>
                  <div className="text-3xl sm:text-4xl font-black mt-1 tracking-tight">
                    {formatCurrency(payroll.net_salary)}
                  </div>
                  <p className="text-xs text-teal-200/80 mt-1">
                    Gross Earned: {formatCurrency(payroll.gross_earned)} + Allowances: {formatCurrency(payroll.allowances)} - Deductions: {formatCurrency(payroll.deductions)}
                  </p>
                </div>

                {is_current_month && (
                  <div className="bg-white/10 backdrop-blur-md rounded-xl p-4 border border-white/15 min-w-[220px]">
                    <div className="flex items-center justify-between text-xs font-semibold text-teal-100">
                      <span>Till-Date Earned</span>
                      <span className="text-[10px] bg-white/20 px-2 py-0.5 rounded-full">
                        {till_date.days_elapsed || 0} days elapsed
                      </span>
                    </div>
                    <div className="text-xl font-bold mt-1 text-white">
                      {formatCurrency(till_date.net_salary || till_date.earned_salary)}
                    </div>
                    <div className="text-[11px] text-teal-200 mt-0.5">
                      Payable: {till_date.payable_days || 0} days | Hours: {formatDuration(till_date.effective_hours)}
                    </div>
                  </div>
                )}
              </div>

              {/* Two-Column Breakdown: Earnings vs Deductions */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

                {/* Earnings Card */}
                <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-5 space-y-4">
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between border-b border-slate-200 pb-2.5">
                    <span className="flex items-center gap-1.5 text-emerald-700">
                      <IndianRupee size={15} /> Earnings Breakdown
                    </span>
                    <span className="text-emerald-700 font-extrabold">{formatCurrency(payroll.gross_earned + payroll.allowances)}</span>
                  </h3>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between items-center py-1">
                      <span className="text-slate-600">Base Salary Rate ({salary_config.salary_type})</span>
                      <span className="font-bold text-slate-800">{formatCurrency(salary_config.base_salary)}</span>
                    </div>

                    <div className="flex justify-between items-center py-1">
                      <div>
                        <span className="text-slate-600">Per Day Rate</span>
                        <p className="text-[10px] text-slate-400">
                          Daily compensation rate
                        </p>
                      </div>
                      <span className="font-semibold text-slate-700">{formatCurrency(payroll.per_day_rate)} / day</span>
                    </div>

                    <div className="flex justify-between items-center py-1">
                      <div>
                        <span className="text-slate-600">Payable Days Credited</span>
                        <p className="text-[10px] text-slate-400">
                          Attended ({attendance_summary.attended_days || 0}) + Paid Leaves ({attendance_summary.paid_leaves || 0})
                        </p>
                      </div>
                      <span className="font-bold text-emerald-700">{attendance_summary.payable_days || 0} days</span>
                    </div>

                    <div className="flex justify-between items-center py-1">
                      <span className="text-slate-600">Special Allowances</span>
                      <span className="font-semibold text-emerald-700">+{formatCurrency(payroll.allowances)}</span>
                    </div>

                    <div className="pt-2 border-t border-slate-200 flex justify-between items-center font-bold">
                      <span className="text-slate-800">Gross Earned</span>
                      <span className="text-emerald-700 text-sm">{formatCurrency(payroll.gross_earned)}</span>
                    </div>
                  </div>
                </div>

                {/* Deductions Card */}
                <div className="bg-slate-50/70 border border-slate-200/80 rounded-2xl p-5 space-y-4">
                  <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider flex items-center justify-between border-b border-slate-200 pb-2.5">
                    <span className="flex items-center gap-1.5 text-red-600">
                      <AlertTriangle size={15} /> Deductions Breakdown
                    </span>
                    <span className="text-red-600 font-extrabold">-{formatCurrency((payroll.absent_deduction || 0) + (payroll.deductions || 0))}</span>
                  </h3>

                  <div className="space-y-2.5 text-xs">
                    <div className="flex justify-between items-center py-1">
                      <div>
                        <span className="text-slate-600">Absent & Shift Shortfall Deductions</span>
                        <p className="text-[10px] text-slate-400">
                          {attendance_summary.unpaid_days || 0} unpaid day(s) / incomplete shift fractions
                        </p>
                      </div>
                      <span className="font-bold text-red-600">-{formatCurrency(payroll.absent_deduction || 0)}</span>
                    </div>

                    <div className="flex justify-between items-center py-1">
                      <div>
                        <span className="text-slate-600">Unpaid Leaves</span>
                        <p className="text-[10px] text-slate-400">Beyond monthly paid allowance</p>
                      </div>
                      <span className="font-semibold text-slate-700">{attendance_summary.unpaid_leaves || 0} days</span>
                    </div>

                    <div className="flex justify-between items-center py-1">
                      <div>
                        <span className="text-slate-600">Other Deductions</span>
                        <p className="text-[10px] text-slate-400">TDS, advances, or clinic penalties</p>
                      </div>
                      <span className="font-semibold text-red-600">-{formatCurrency(payroll.deductions || 0)}</span>
                    </div>

                    {attendance_summary.incomplete_checkouts > 0 && (
                      <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 text-amber-800 text-[11px] flex items-start gap-1.5">
                        <Info size={14} className="shrink-0 mt-0.5 text-amber-600" />
                        <span>
                          Notice: {attendance_summary.incomplete_checkouts} shift(s) had missing check-outs, resulting in 0 credited hours for those shifts.
                        </span>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-200 flex justify-between items-center font-bold">
                      <span className="text-slate-800">Total Deductions</span>
                      <span className="text-red-600 text-sm">-{formatCurrency((payroll.absent_deduction || 0) + (payroll.deductions || 0))}</span>
                    </div>
                  </div>
                </div>

              </div>

              {/* Attendance & Shift Performance Summary */}
              <div className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-4 shadow-2xs">
                <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Clock size={14} className="text-teal-600" /> Attendance & Hours Performance
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                  <StatBox label="Present Days" value={attendance_summary.present_days || 0} sub="At clinic" color="emerald" />
                  <StatBox label="Paid Leaves" value={`${attendance_summary.paid_leaves || 0} / ${salary_config.paid_leaves_per_month || 0}`} sub="Approved" color="teal" />
                  <StatBox label="Unpaid Days" value={attendance_summary.unpaid_days || 0} sub="Deducted" color="slate" />
                  <StatBox label="Payable Days" value={attendance_summary.payable_days || 0} sub="Credited days" color="blue" />
                  <StatBox label="Actual Hours" value={formatDuration(attendance_summary.total_actual_hours)} sub="Punched time" color="slate" />
                  <StatBox label="Effective Hours" value={formatDuration(attendance_summary.total_effective_hours)} sub="Shift capped" color="indigo" />
                </div>
              </div>

            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 2: DAY-BY-DAY ATTENDANCE & PAY BREAKDOWN              */}
          {/* ========================================================= */}
          {activeTab === 'daily' && (
            <div className="space-y-4 animate-in fade-in duration-200">
              <div className="flex justify-between items-center flex-wrap gap-2">
                <p className="text-xs text-slate-500">
                  Showing daily shift scheduling, working hours calculation, overtime capping, and daily earned credits.
                </p>
                <button
                  onClick={handleExportBreakdownExcel}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg flex items-center gap-1.5 transition-all"
                >
                  <Download size={14} /> Export Table to Excel
                </button>
              </div>

              {daily_breakdown && daily_breakdown.length > 0 ? (
                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse min-w-[760px]">
                    <thead>
                      <tr className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-bold uppercase text-[10px] tracking-wider">
                        <th className="py-2.5 px-3">Day / Date</th>
                        <th className="py-2.5 px-3">Status</th>
                        <th className="py-2.5 px-3">Shift Name</th>
                        <th className="py-2.5 px-3">Check In - Out</th>
                        <th className="py-2.5 px-3">Actual Hours</th>
                        <th className="py-2.5 px-3">Effective Hours</th>
                        <th className="py-2.5 px-3 text-center">Day Fraction</th>
                        <th className="py-2.5 px-3 text-right">Day Earned</th>
                        <th className="py-2.5 px-3 text-right">Shortfall</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {daily_breakdown.map((cell, idx) => (
                        <tr
                          key={idx}
                          className="hover:bg-slate-50/80 transition-colors"
                        >
                          <td className="py-2 px-3 font-semibold text-slate-700 whitespace-nowrap">
                            <span className="font-mono text-slate-400 mr-1.5">#{cell.day}</span>
                            {cell.date}
                          </td>
                          <td className="py-2 px-3 whitespace-nowrap">
                            {getStatusBadge(cell.status)}
                          </td>
                          <td className="py-2 px-3 text-slate-600 truncate max-w-[140px]" title={cell.shift_name}>
                            {cell.shift_name || '—'}
                            {cell.shift_hours ? <span className="text-[10px] text-slate-400 ml-1">({formatDuration(cell.shift_hours)})</span> : null}
                          </td>
                          <td className="py-2 px-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                            {cell.check_in && cell.check_in !== '—' ? (
                              <span className="inline-flex items-center gap-1">
                                <span>{cell.check_in} - {cell.check_out || '??'}</span>
                                {(cell.is_overnight || (String(cell.check_in).includes('PM') && String(cell.check_out || '').includes('AM'))) && (
                                  <span className="px-1 py-0.2 rounded text-[9px] font-bold bg-indigo-100 text-indigo-700">
                                    +1d
                                  </span>
                                )}
                              </span>
                            ) : '—'}
                          </td>
                          <td className="py-2 px-3 font-semibold text-slate-700 whitespace-nowrap">
                            {cell.actual_hours !== undefined ? formatDuration(cell.actual_hours) : '—'}
                          </td>
                          <td className="py-2 px-3 font-semibold text-teal-700 whitespace-nowrap">
                            {cell.effective_hours !== undefined ? formatDuration(cell.effective_hours) : '—'}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${cell.day_fraction === 1 ? 'bg-emerald-50 text-emerald-700' :
                                cell.day_fraction > 0 ? 'bg-amber-50 text-amber-700' : 'bg-slate-100 text-slate-400'
                              }`}>
                              {cell.day_fraction !== undefined ? `${(cell.day_fraction * 100).toFixed(0)}%` : '0%'}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right font-bold text-emerald-700 whitespace-nowrap">
                            {formatCurrency(cell.earned_amount)}
                          </td>
                          <td className="py-2 px-3 text-right font-semibold text-red-600 whitespace-nowrap">
                            {cell.deduction ? `-${formatCurrency(cell.deduction)}` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="py-12 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  No day-by-day cell breakdown available for this month.
                </div>
              )}
            </div>
          )}

        </div>

        {/* --- FOOTER --- */}
        <div className="p-4 sm:p-5 border-t border-slate-100 bg-slate-50/80 flex justify-between items-center shrink-0">
          <div className="text-xs text-slate-500">
            Computed on Shift Hours & Attendance • Overtime capped at scheduled shift hours
          </div>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold rounded-xl transition-all shadow-xs"
          >
            Done
          </button>
        </div>

      </div>
    </div>
  );
};

const StatBox = ({ label, value, sub, color = 'slate' }) => {
  const colorMap = {
    emerald: 'text-emerald-700 bg-emerald-50/70 border-emerald-100',
    teal: 'text-teal-700 bg-teal-50/70 border-teal-100',
    purple: 'text-purple-700 bg-purple-50/70 border-purple-100',
    blue: 'text-blue-700 bg-blue-50/70 border-blue-100',
    indigo: 'text-indigo-700 bg-indigo-50/70 border-indigo-100',
    slate: 'text-slate-700 bg-slate-100/70 border-slate-200',
  };

  return (
    <div className={`p-3 rounded-xl border ${colorMap[color] || colorMap.slate} space-y-0.5`}>
      <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 truncate">{label}</p>
      <p className="text-base font-black truncate">{value}</p>
      {sub && <p className="text-[10px] text-slate-400 truncate">{sub}</p>}
    </div>
  );
};

export default StaffPayslipModal;
