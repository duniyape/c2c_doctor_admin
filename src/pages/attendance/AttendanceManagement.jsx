import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  CalendarCheck,
  Calendar,
  Clock,
  UserCheck,
  UserX,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Search,
  Filter,
  Download,
  Plus,
  RefreshCw,
  Eye,
  FileText,
  ThumbsUp,
  ThumbsDown,
  Layers,
  Sparkles,
  Briefcase,
  Check,
  X,
  Clock4,
  LogIn,
  LogOut,
  Timer,
  ChevronRight,
  ChevronLeft,
  User,
  Building2,
  MessageCircle,
  ShieldCheck,
  IndianRupee,
  Moon,
  Edit3,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import Swal from 'sweetalert2';
import dayjs from 'dayjs';
import * as XLSX from 'xlsx';
import { saveAs } from 'file-saver';
import {
  getDoctorId,
  fetchStaffMembers,
  checkInStaff,
  checkOutStaff,
  updateAttendanceRecord,
  fetchDailyAttendance,
  fetchStaffAttendanceHistory,
  applyForLeave,
  fetchStaffLeaves,
  reviewLeaveRequest,
  fetchMonthlyAttendanceSummary,
  fetchAllDoctorLeaveRequests
} from '../../api/attendanceApi';
import { fetchDoctorShifts } from '../../api/shiftApi';
import MarkAttendanceModal from './MarkAttendanceModal';

/**
 * Format ISO datetime string to 12-hour format e.g. "09:15 AM"
 */
const formatTime = (isoStr) => {
  if (!isoStr) return '--:--';
  const d = dayjs(isoStr);
  return d.isValid() ? d.format('hh:mm A') : isoStr;
};

/**
 * Format ISO datetime or YYYY-MM-DD to short date e.g. "17 Nov"
 */
const formatShortDate = (dateOrIso) => {
  if (!dateOrIso) return '';
  const d = dayjs(dateOrIso);
  return d.isValid() ? d.format('DD MMM') : '';
};

/**
 * Extract YYYY-MM-DD calendar date from check_in ISO string (fallback to record.date)
 */
const getRecordCheckInDate = (record) => {
  if (!record) return null;
  if (record.check_in) {
    const d = dayjs(record.check_in);
    if (d.isValid()) return d.format('YYYY-MM-DD');
  }
  return record.date || null;
};

/**
 * Extract YYYY-MM-DD calendar date from check_out ISO string
 */
const getRecordCheckOutDate = (record) => {
  if (!record || !record.check_out) return null;
  const d = dayjs(record.check_out);
  return d.isValid() ? d.format('YYYY-MM-DD') : null;
};

/**
 * Determine whether an attendance record spans across different calendar dates (overnight shift)
 */
const isOvernightRecord = (record, referenceDate = null) => {
  if (!record || !record.check_in) return false;
  const inDate = getRecordCheckInDate(record);
  const outDate = getRecordCheckOutDate(record);
  if (inDate && outDate) {
    return outDate !== inDate;
  }
  if (record._isOvernightCarryover || record.is_overnight) {
    return true;
  }
  if (inDate && !outDate) {
    const compareDate = referenceDate || dayjs().format('YYYY-MM-DD');
    return inDate < compareDate;
  }
  return false;
};

/**
 * Format total minutes into zero-padded "00h 00m" format (e.g. 510 -> "08h 30m", 0 -> "00h 00m")
 */
const formatDurationFromMinutes = (totalMinutes) => {
  const safeMins = Math.max(0, Math.round(Number(totalMinutes) || 0));
  const hrs = Math.floor(safeMins / 60);
  const mins = safeMins % 60;
  return `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
};

/**
 * Format decimal hours into zero-padded "00h 00m" format (e.g. 8.5 -> "08h 30m", 0 -> "00h 00m")
 */
const formatDecimalHours = (decimalHours) => {
  const num = Number(decimalHours);
  if (isNaN(num) || num <= 0) return '00h 00m';
  return formatDurationFromMinutes(Math.round(num * 60));
};

/**
 * Calculate duration between check_in and check_out (supports overnight shifts across different dates)
 */
const computeWorkingHours = (checkInIso, checkOutIso) => {
  if (!checkInIso) return { text: '--', hours: 0, minutes: 0, isActive: false, isOvernight: false };

  const start = dayjs(checkInIso);
  let end = checkOutIso ? dayjs(checkOutIso) : dayjs();

  if (!start.isValid() || !end.isValid()) {
    return { text: '--', hours: 0, minutes: 0, isActive: false, isOvernight: false };
  }

  // Handle overnight wrap-around if time-only or end precedes start
  if (checkOutIso && end.isBefore(start)) {
    end = end.add(1, 'day');
  }

  const diffMinutes = Math.max(0, end.diff(start, 'minute'));
  const text = formatDurationFromMinutes(diffMinutes);
  const decimalHours = parseFloat((diffMinutes / 60).toFixed(2));
  const isOvernight = start.format('YYYY-MM-DD') !== end.format('YYYY-MM-DD');

  return { text, hours: decimalHours, minutes: diffMinutes, isActive: !checkOutIso, isOvernight };
};

export default function AttendanceManagement() {
  const [activeTab, setActiveTab] = useState('daily'); // 'daily' | 'leaves' | 'summary'

  // Date selection (default today YYYY-MM-DD in IST/local)
  const [selectedDate, setSelectedDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [selectedMonth, setSelectedMonth] = useState(dayjs().format('YYYY-MM'));

  // Data states
  const [staffList, setStaffList] = useState([]);
  const [dailyRecords, setDailyRecords] = useState([]);
  const [prevDayRecords, setPrevDayRecords] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [error, setError] = useState(null);

  // Admin Date-Time Attendance Modal State (Mark Check-In / Check-Out / Edit)
  const [attendanceModal, setAttendanceModal] = useState({
    isOpen: false,
    mode: 'mark', // 'mark' | 'checkout' | 'edit'
    staff: null,
    record: null,
    defaultDate: null,
  });
  const [modalSubmitting, setModalSubmitting] = useState(false);

  // Search & Filter
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState('all'); // 'all' | 'checked_in' | 'on_duty' | 'completed' | 'not_checked_in'

  // Leave & Official Duty Management State
  const [leaveRequests, setLeaveRequests] = useState([]);
  const [leaveLoading, setLeaveLoading] = useState(false);
  const [leaveFilter, setLeaveFilter] = useState('all'); // 'all' | 'pending' | 'approved' | 'rejected'
  const [dutyFilter, setDutyFilter] = useState('all'); // 'all' | 'pending' | 'approved' | 'rejected'
  const [isApplyLeaveOpen, setIsApplyLeaveOpen] = useState(false);
  const [leaveFormData, setLeaveFormData] = useState({
    staff_id: '',
    start_date: dayjs().format('YYYY-MM-DD'),
    end_date: dayjs().add(1, 'day').format('YYYY-MM-DD'),
    reason: '',
  });

  // Separate pure leave requests and official duty requests
  const pureLeaveRequests = useMemo(() => {
    return leaveRequests.filter((l) => l.request_type !== 'official_duty');
  }, [leaveRequests]);

  const officialDutyRequests = useMemo(() => {
    return leaveRequests.filter((l) => l.request_type === 'official_duty');
  }, [leaveRequests]);

  // Leave Tab Pagination & Search
  const [leavePage, setLeavePage] = useState(1);
  const [leaveLimit, setLeaveLimit] = useState(10);
  const [leaveSearch, setLeaveSearch] = useState('');

  // Official Duty Tab Pagination & Search
  const [dutyPage, setDutyPage] = useState(1);
  const [dutyLimit, setDutyLimit] = useState(10);
  const [dutySearch, setDutySearch] = useState('');

  // Filtered & Paginated Pure Leave Requests
  const filteredLeaves = useMemo(() => {
    return pureLeaveRequests.filter((l) => {
      if (leaveFilter !== 'all' && l.status !== leaveFilter) return false;
      if (leaveSearch.trim()) {
        const q = leaveSearch.toLowerCase().trim();
        const nameMatch = (l.staff_name || '').toLowerCase().includes(q);
        const reasonMatch = (l.reason || '').toLowerCase().includes(q);
        const idMatch = String(l.staff_id || '').toLowerCase().includes(q);
        if (!nameMatch && !reasonMatch && !idMatch) return false;
      }
      return true;
    });
  }, [pureLeaveRequests, leaveFilter, leaveSearch]);

  const leaveTotalPages = Math.max(1, Math.ceil(filteredLeaves.length / leaveLimit));
  const paginatedLeaves = useMemo(() => {
    const start = (leavePage - 1) * leaveLimit;
    return filteredLeaves.slice(start, start + leaveLimit);
  }, [filteredLeaves, leavePage, leaveLimit]);

  // Filtered & Paginated Official Duty Requests
  const filteredDuty = useMemo(() => {
    return officialDutyRequests.filter((d) => {
      if (dutyFilter !== 'all' && d.status !== dutyFilter) return false;
      if (dutySearch.trim()) {
        const q = dutySearch.toLowerCase().trim();
        const nameMatch = (d.staff_name || '').toLowerCase().includes(q);
        const reasonMatch = (d.reason || '').toLowerCase().includes(q);
        const shiftMatch = (d.shift_name || '').toLowerCase().includes(q);
        const idMatch = String(d.staff_id || '').toLowerCase().includes(q);
        if (!nameMatch && !reasonMatch && !shiftMatch && !idMatch) return false;
      }
      return true;
    });
  }, [officialDutyRequests, dutyFilter, dutySearch]);

  const dutyTotalPages = Math.max(1, Math.ceil(filteredDuty.length / dutyLimit));
  const paginatedDuty = useMemo(() => {
    const start = (dutyPage - 1) * dutyLimit;
    return filteredDuty.slice(start, start + dutyLimit);
  }, [filteredDuty, dutyPage, dutyLimit]);

  // Monthly Summary State
  const [monthlySummaries, setMonthlySummaries] = useState({});
  const [summaryLoading, setSummaryLoading] = useState(false);

  // Individual Staff History Modal State
  const [selectedStaffForHistory, setSelectedStaffForHistory] = useState(null);
  const [staffHistoryRecords, setStaffHistoryRecords] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyDateRange, setHistoryDateRange] = useState({
    startDate: dayjs().subtract(30, 'day').format('YYYY-MM-DD'),
    endDate: dayjs().format('YYYY-MM-DD'),
  });

  const doctorId = getDoctorId();

  // Keep a ref of staffList to avoid infinite re-render loops in dependency arrays
  const staffListRef = useRef(staffList);
  useEffect(() => {
    staffListRef.current = staffList;
  }, [staffList]);

  // Helper to extract staff identifier
  const getStaffId = (staff) => staff?.employee_id || staff?.EmpID || staff?._id || '';

  // 1. Fetch Staff & Daily Attendance Data
  const loadDailyData = useCallback(async (isRefresh = false) => {
    if (!doctorId) {
      setError('Doctor ID not found. Please log in.');
      setLoading(false);
      return;
    }

    if (isRefresh) {
      setRefreshing(true);
    } else if (staffListRef.current.length === 0) {
      setLoading(true);
    }
    setError(null);

    try {
      const isToday = selectedDate === dayjs().format('YYYY-MM-DD');
      const prevDate = dayjs(selectedDate).subtract(1, 'day').format('YYYY-MM-DD');
      const currentStaff = staffListRef.current;

      const [staffData, attendanceData, prevAttendanceData] = await Promise.all([
        isRefresh || currentStaff.length === 0 ? fetchStaffMembers(doctorId) : Promise.resolve(currentStaff),
        fetchDailyAttendance(doctorId, selectedDate),
        fetchDailyAttendance(doctorId, prevDate).catch(() => null),
      ]);

      if (Array.isArray(staffData) && staffData.length > 0) {
        staffListRef.current = staffData;
        setStaffList(staffData);
      }

      let fetchedDaily = [];
      if (attendanceData && attendanceData.success && Array.isArray(attendanceData.data)) {
        fetchedDaily = attendanceData.data;
      } else if (Array.isArray(attendanceData)) {
        fetchedDaily = attendanceData;
      }

      let fetchedPrevDaily = [];
      if (prevAttendanceData && prevAttendanceData.success && Array.isArray(prevAttendanceData.data)) {
        fetchedPrevDaily = prevAttendanceData.data;
      } else if (Array.isArray(prevAttendanceData)) {
        fetchedPrevDaily = prevAttendanceData;
      }

      // If fetchedDaily is empty but it's today and staffData has attendance records from staff-list
      if (fetchedDaily.length === 0 && isToday && Array.isArray(staffData)) {
        const embeddedRecords = staffData
          .filter((s) => s.check_in || s.attendance_id)
          .map((s) => ({
            _id: s.attendance_id,
            staff_id: s._id,
            staff_name: s.name,
            doctor_id: doctorId,
            date: s.check_in ? dayjs(s.check_in).format('YYYY-MM-DD') : selectedDate,
            check_in: s.check_in,
            check_out: s.check_out,
            status: s.attendance_status || 'present',
            working_hours: s.working_hours,
          }));
        if (embeddedRecords.length > 0) {
          fetchedDaily = embeddedRecords;
        }
      }

      setDailyRecords(fetchedDaily);
      setPrevDayRecords(fetchedPrevDaily);
    } catch (err) {
      console.error('Failed to load daily attendance data:', err);
      setError(err.response?.data?.message || err.message || 'Error loading attendance data');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [doctorId, selectedDate]);

  useEffect(() => {
    loadDailyData();
  }, [loadDailyData]);

  // Fetch doctor shifts once for shift selector in Admin Attendance Modal
  useEffect(() => {
    if (!doctorId) return;
    fetchDoctorShifts(doctorId)
      .then((res) => {
        if (Array.isArray(res)) setShifts(res);
        else if (res && Array.isArray(res.data)) setShifts(res.data);
        else if (res && Array.isArray(res.shifts)) setShifts(res.shifts);
      })
      .catch((err) => console.warn('Could not fetch shifts:', err?.message));
  }, [doctorId]);

  // 2. Fetch All Leaves & Duty Requests
  const loadAllLeaveRequests = useCallback(async () => {
    if (!doctorId) return;
    setLeaveLoading(true);

    try {
      // 1. Try single bulk endpoint (/attendance/leave-list/<doctor_id>)
      try {
        const bulkRes = await fetchAllDoctorLeaveRequests(doctorId, { limit: 500 });
        if (bulkRes && bulkRes.success && Array.isArray(bulkRes.data)) {
          setLeaveRequests(bulkRes.data);
          setLeaveLoading(false);
          return;
        }
      } catch (bulkErr) {
        console.warn('Single bulk endpoint not available, falling back to per-staff fetch:', bulkErr.message);
      }

      // 2. Fallback to per-staff fetch if single bulk endpoint is unavailable
      let currentStaff = staffListRef.current;
      if (currentStaff.length === 0) {
        currentStaff = await fetchStaffMembers(doctorId);
        if (Array.isArray(currentStaff) && currentStaff.length > 0) {
          staffListRef.current = currentStaff;
          setStaffList(currentStaff);
        }
      }

      if (!Array.isArray(currentStaff) || currentStaff.length === 0) {
        setLeaveRequests([]);
        return;
      }

      const promises = currentStaff.map((s) => {
        const sId = getStaffId(s);
        return fetchStaffLeaves(sId, doctorId)
          .then((res) => (res && res.data ? res.data : []))
          .catch(() => []);
      });

      const results = await Promise.all(promises);
      const allLeaves = results.flat();
      allLeaves.sort((a, b) => new Date(b.created_at || b.start_date) - new Date(a.created_at || a.start_date));
      setLeaveRequests(allLeaves);
    } catch (err) {
      console.error('Error fetching leave requests:', err);
    } finally {
      setLeaveLoading(false);
    }
  }, [doctorId]);

  useEffect(() => {
    if (activeTab === 'leaves' || activeTab === 'duty') {
      loadAllLeaveRequests();
    }
  }, [activeTab, loadAllLeaveRequests]);

  // 3. Fetch Monthly Summaries
  const loadMonthlySummaries = useCallback(async () => {
    if (!doctorId) return;
    setSummaryLoading(true);

    try {
      let currentStaff = staffListRef.current;
      if (currentStaff.length === 0) {
        currentStaff = await fetchStaffMembers(doctorId);
        if (Array.isArray(currentStaff) && currentStaff.length > 0) {
          staffListRef.current = currentStaff;
          setStaffList(currentStaff);
        }
      }

      if (!Array.isArray(currentStaff) || currentStaff.length === 0) return;

      const summaryMap = {};
      await Promise.all(
        currentStaff.map(async (s) => {
          const sId = getStaffId(s);
          try {
            const res = await fetchMonthlyAttendanceSummary(sId, doctorId, selectedMonth);
            if (res && (res.data || res.summary)) {
              summaryMap[sId] = res.data || res.summary;
            }
          } catch (err) {
            console.error(`Failed to load summary for ${sId}:`, err);
          }
        })
      );
      setMonthlySummaries(summaryMap);
    } catch (err) {
      console.error('Error loading monthly summaries:', err);
    } finally {
      setSummaryLoading(false);
    }
  }, [doctorId, selectedMonth]);

  useEffect(() => {
    if (activeTab === 'summary') {
      loadMonthlySummaries();
    }
  }, [activeTab, loadMonthlySummaries]);

  // Active overnight shifts from previous day (checked in yesterday evening, not yet checked out)
  const activeOvernightMap = useMemo(() => {
    const map = {};
    const todayStaffIds = new Set(dailyRecords.map((r) => r.staff_id).filter(Boolean));
    prevDayRecords.forEach((rec) => {
      if (rec.staff_id && rec.check_in && !rec.check_out && !todayStaffIds.has(rec.staff_id)) {
        map[rec.staff_id] = {
          ...rec,
          _isOvernightCarryover: true,
        };
      }
    });
    // Also detect any open overnight shift embedded directly inside dailyRecords with an earlier check-in date
    dailyRecords.forEach((rec) => {
      if (rec.staff_id && rec.check_in && !rec.check_out) {
        const inDate = getRecordCheckInDate(rec);
        if (inDate && inDate < selectedDate) {
          map[rec.staff_id] = {
            ...rec,
            _isOvernightCarryover: true,
          };
        }
      }
    });
    return map;
  }, [dailyRecords, prevDayRecords, selectedDate]);

  // Previous day's overnight shifts that ALREADY checked out on selectedDate morning
  const completedOvernightTodayMap = useMemo(() => {
    const map = {};
    prevDayRecords.forEach((rec) => {
      if (rec.staff_id && rec.check_in && rec.check_out) {
        const outDate = getRecordCheckOutDate(rec);
        if (outDate === selectedDate) {
          map[rec.staff_id] = rec;
        }
      }
    });
    return map;
  }, [prevDayRecords, selectedDate]);

  // List of active overnight staff (for the overnight alert banner)
  const activeOvernightList = useMemo(() => {
    return Object.values(activeOvernightMap).map((rec) => {
      const staff = staffList.find((s) => getStaffId(s) === rec.staff_id);
      return {
        record: rec,
        staff: staff || { _id: rec.staff_id, name: rec.staff_name || 'Staff', role: 'staff' },
      };
    });
  }, [activeOvernightMap, staffList]);

  // Map of daily records grouped as an array per staff_id (supports multiple shifts on the same day)
  const staffRecordsMap = useMemo(() => {
    const map = {};
    dailyRecords.forEach((rec) => {
      if (rec.staff_id) {
        if (!map[rec.staff_id]) map[rec.staff_id] = [];
        const inDate = getRecordCheckInDate(rec);
        const item =
          inDate && inDate < selectedDate && !rec.check_out
            ? { ...rec, _isOvernightCarryover: true }
            : rec;
        map[rec.staff_id].push(item);
      }
    });

    // Merge open overnight shifts from previous day so staff can be checked out on today's view
    Object.entries(activeOvernightMap).forEach(([sId, rec]) => {
      if (!map[sId]) {
        map[sId] = [rec];
      } else {
        const alreadyIn = map[sId].some((r) => r._id === rec._id);
        if (!alreadyIn) {
          map[sId].unshift(rec);
        }
      }
    });

    // Sort records chronologically by check-in time for each staff member
    Object.keys(map).forEach((sId) => {
      map[sId].sort((a, b) => new Date(a.check_in || a.date) - new Date(b.check_in || b.date));
    });

    return map;
  }, [dailyRecords, activeOvernightMap, selectedDate]);

  // Primary record map for fast single-record lookups (prefers active open shift, else latest completed shift)
  const staffAttendanceMap = useMemo(() => {
    const map = {};
    Object.entries(staffRecordsMap).forEach(([sId, records]) => {
      if (!records || records.length === 0) return;
      const active = records.find((r) => !r.check_out);
      if (active) {
        map[sId] = active;
      } else {
        map[sId] = records[records.length - 1];
      }
    });
    return map;
  }, [staffRecordsMap]);

  // Filtered staff list for Daily Tab (accurately handles multiple shifts)
  const filteredStaff = useMemo(() => {
    return staffList.filter((staff) => {
      const sId = getStaffId(staff);
      const records = staffRecordsMap[sId] || [];
      const hasActive = records.some((r) => !r.check_out);
      const isCompleted = records.length > 0 && !hasActive;
      const isNotCheckedIn = records.length === 0;

      // Filter by status mode
      if (filterMode === 'on_duty') {
        if (!hasActive) return false;
      } else if (filterMode === 'completed') {
        if (!isCompleted) return false;
      } else if (filterMode === 'not_checked_in') {
        if (!isNotCheckedIn) return false;
      } else if (filterMode === 'checked_in') {
        if (isNotCheckedIn) return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const nameMatch = (staff.name || '').toLowerCase().includes(q);
        const roleMatch = (staff.role || '').toLowerCase().includes(q);
        const idMatch = String(sId).toLowerCase().includes(q);
        if (!nameMatch && !roleMatch && !idMatch) return false;
      }

      return true;
    });
  }, [staffList, staffRecordsMap, filterMode, searchQuery]);

  // Daily Statistics (sums working duration from all shifts for each staff)
  const dailyStats = useMemo(() => {
    const total = staffList.length;
    let onDuty = 0;
    let completed = 0;
    let notCheckedIn = 0;
    let totalLoggedMinutes = 0;
    let totalShiftsCompleted = 0;

    staffList.forEach((staff) => {
      const sId = getStaffId(staff);
      const records = staffRecordsMap[sId] || [];

      if (records.length === 0) {
        notCheckedIn++;
      } else {
        const hasActive = records.some((r) => !r.check_out);
        if (hasActive) {
          onDuty++;
        } else {
          completed++;
        }

        records.forEach((rec) => {
          if (!rec.check_out) {
            const { minutes } = computeWorkingHours(rec.check_in, null);
            totalLoggedMinutes += minutes;
          } else {
            const { minutes } = computeWorkingHours(rec.check_in, rec.check_out);
            totalLoggedMinutes += minutes;
            totalShiftsCompleted++;
          }
        });
      }
    });

    const checkedInTotal = onDuty + completed;
    const attendanceRate = total > 0 ? Math.round((checkedInTotal / total) * 100) : 0;

    return {
      total,
      onDuty,
      completed,
      notCheckedIn,
      checkedInTotal,
      attendanceRate,
      totalHours: formatDurationFromMinutes(totalLoggedMinutes),
      totalShiftsCompleted,
    };
  }, [staffList, staffRecordsMap]);

  // 4. OPEN ADMIN ATTENDANCE MODAL HELPERS (Mark / Check-Out / Edit)
  const openMarkAttendanceModal = (staff, customDate = null) => {
    const sId = getStaffId(staff);
    if (!sId) {
      Swal.fire('Error', 'Staff ID is missing for this employee', 'error');
      return;
    }

    const existingRecords = staffRecordsMap[sId] || [];
    const openShift =
      existingRecords.find((r) => !r.check_out) || (!customDate ? activeOvernightMap[sId] : null);

    // If staff still has an active shift open without check-out, prompt to check out first
    if (openShift) {
      Swal.fire({
        icon: 'warning',
        title: 'Active Shift in Progress',
        text: `${staff.name || 'This staff member'} is currently checked in for ${openShift.shift_name ? `shift "${openShift.shift_name}"` : 'a shift'
          } from ${formatShortDate(openShift.check_in || openShift.date)} (${formatTime(
            openShift.check_in
          )}). Please Check Out this active shift before starting a new shift.`,
        showCancelButton: true,
        confirmButtonText: 'Check Out Active Shift',
        confirmButtonColor: '#4f46e5',
        cancelButtonText: 'Cancel',
      }).then((res) => {
        if (res.isConfirmed) {
          openCheckOutModal(staff, openShift);
        }
      });
      return;
    }

    // Check if staff has already attended all configured clinic shifts today
    const attendedShiftIds = new Set(existingRecords.map((r) => r.shift_id).filter(Boolean));
    const availableShifts = shifts.filter((s) => !attendedShiftIds.has(s._id));
    if (shifts.length > 0 && availableShifts.length === 0) {
      Swal.fire({
        icon: 'info',
        title: 'All Shifts Completed',
        text: `${staff.name || 'This staff member'} has already completed all configured clinic shifts (${shifts.length}) on this date.`,
        confirmButtonColor: '#059669',
      });
      return;
    }

    setAttendanceModal({
      isOpen: true,
      mode: 'mark',
      staff,
      record: null,
      defaultDate: customDate || selectedDate,
      existingRecords,
    });
  };

  const openCheckOutModal = (staff, record) => {
    if (!record || !record._id) {
      Swal.fire('Error', 'Attendance record not found to check out.', 'error');
      return;
    }

    setAttendanceModal({
      isOpen: true,
      mode: 'checkout',
      staff,
      record,
      defaultDate: selectedDate,
    });
  };

  const openEditAttendanceModal = (staff, record) => {
    if (!record || !record._id) {
      Swal.fire('Error', 'Attendance record not found to edit.', 'error');
      return;
    }

    setAttendanceModal({
      isOpen: true,
      mode: 'edit',
      staff,
      record,
      defaultDate: record.date || selectedDate,
    });
  };

  const closeAttendanceModal = () => {
    if (modalSubmitting) return;
    setAttendanceModal({
      isOpen: false,
      mode: 'mark',
      staff: null,
      record: null,
      defaultDate: null,
    });
  };

  // 5. UNIFIED SUBMIT HANDLER FOR ADMIN DATE-TIME ATTENDANCE MODAL
  const handleAttendanceModalSubmit = async ({ mode, staff, record, payload }) => {
    const sId = getStaffId(staff);
    if (!sId) return;

    setModalSubmitting(true);
    setActionLoadingId(sId);

    try {
      if (mode === 'mark') {
        const res = await checkInStaff({
          doctor_id: doctorId,
          staff_id: sId,
          check_in: payload.check_in,
          check_out: payload.check_out,
          shift_id: payload.shift_id,
          remarks: payload.remarks,
        });

        if (res && res.success) {
          const item = res.data || res;
          const isOvernight = Boolean(item.is_overnight || isOvernightRecord(item));
          const hasOut = Boolean(item.check_out);
          const duration = hasOut ? computeWorkingHours(item.check_in, item.check_out) : null;

          Swal.fire({
            icon: 'success',
            title: hasOut
              ? isOvernight
                ? 'Overnight Attendance Saved'
                : 'Attendance Saved'
              : 'Check-In Recorded',
            text: hasOut
              ? `${staff.name || 'Staff'}: ${formatShortDate(item.check_in)} ${formatTime(item.check_in)} → ${formatShortDate(item.check_out)} ${formatTime(item.check_out)} (${duration?.text || '--'})`
              : `${staff.name || 'Staff'} checked in at ${formatTime(item.check_in)} (${formatShortDate(item.check_in)})`,
            timer: 2800,
            showConfirmButton: false,
            toast: true,
            position: 'top-end',
          });

          setAttendanceModal({ isOpen: false, mode: 'mark', staff: null, record: null, defaultDate: null });
          await loadDailyData(true);
          if (selectedStaffForHistory && getStaffId(selectedStaffForHistory) === sId) {
            handleOpenStaffHistory(selectedStaffForHistory);
          }
        }
      } else if (mode === 'checkout') {
        const res = await checkOutStaff(record._id, {
          check_out: payload.check_out,
          remarks: payload.remarks,
        });

        if (res && res.success) {
          const item = res.data || res;
          const checkOutTime = item.check_out || payload.check_out;
          const duration = computeWorkingHours(record.check_in, checkOutTime);
          const inDate = getRecordCheckInDate(record);
          const outDate = dayjs(checkOutTime).format('YYYY-MM-DD');
          const crossedMidnight = Boolean(item.is_overnight || (inDate && outDate && inDate !== outDate));

          Swal.fire({
            icon: 'success',
            title: crossedMidnight ? 'Overnight Check-Out Recorded' : 'Check-Out Recorded',
            text: crossedMidnight
              ? `${staff.name || 'Staff'} checked out at ${formatTime(checkOutTime)} (${formatShortDate(outDate)}) • Shift from ${formatShortDate(inDate)} • Total: ${duration.text}`
              : `${staff.name || 'Staff'} checked out at ${formatTime(checkOutTime)} • Total: ${duration.text}`,
            timer: 3000,
            showConfirmButton: false,
            toast: true,
            position: 'top-end',
          });

          setAttendanceModal({ isOpen: false, mode: 'mark', staff: null, record: null, defaultDate: null });
          await loadDailyData(true);
          if (selectedStaffForHistory && getStaffId(selectedStaffForHistory) === sId) {
            handleOpenStaffHistory(selectedStaffForHistory);
          }
        }
      } else if (mode === 'edit') {
        const res = await updateAttendanceRecord(record._id, {
          check_in: payload.check_in,
          check_out: payload.check_out,
          shift_id: payload.shift_id,
          remarks: payload.remarks,
        });

        if (res && res.success) {
          const item = res.data || res;
          const duration = item.check_out ? computeWorkingHours(item.check_in, item.check_out) : null;

          Swal.fire({
            icon: 'success',
            title: 'Attendance Updated',
            text: item.check_out
              ? `${staff.name || 'Staff'} updated • ${formatTime(item.check_in)} → ${formatTime(item.check_out)} (${duration?.text || '--'})`
              : `${staff.name || 'Staff'} check-in updated to ${formatTime(item.check_in)}`,
            timer: 2600,
            showConfirmButton: false,
            toast: true,
            position: 'top-end',
          });

          setAttendanceModal({ isOpen: false, mode: 'mark', staff: null, record: null, defaultDate: null });
          await loadDailyData(true);
          if (selectedStaffForHistory && getStaffId(selectedStaffForHistory) === sId) {
            handleOpenStaffHistory(selectedStaffForHistory);
          }
        }
      }
    } catch (err) {
      console.error('Attendance save error:', err);
      const isConflict = err.response?.status === 409;
      Swal.fire({
        icon: isConflict ? 'info' : 'error',
        title: isConflict ? 'Attendance Already Exists' : 'Action Failed',
        text: err.response?.data?.message || err.response?.data?.error || err.message || 'Unable to save attendance',
        confirmButtonColor: '#059669',
      });
    } finally {
      setModalSubmitting(false);
      setActionLoadingId(null);
    }
  };

  // 7. Bulk Check-In Remaining Staff
  const handleBulkCheckIn = async () => {
    const notChecked = staffList.filter((s) => (staffRecordsMap[getStaffId(s)] || []).length === 0);
    if (notChecked.length === 0) {
      Swal.fire('All Checked In', 'All staff members are already checked in for today.', 'info');
      return;
    }

    const result = await Swal.fire({
      title: `Check In ${notChecked.length} Staff Members?`,
      text: `This will mark check-in for all remaining staff on ${dayjs(selectedDate).format('DD MMM YYYY')}.`,
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Yes, Check In All',
      confirmButtonColor: '#059669',
      cancelButtonColor: '#6b7280',
    });

    if (result.isConfirmed) {
      const isToday = selectedDate === dayjs().format('YYYY-MM-DD');
      let count = 0;
      for (const staff of notChecked) {
        try {
          const sId = getStaffId(staff);
          const shiftIdToUse = staff.shift_id || (shifts.length > 0 ? shifts[0]._id : null);
          await checkInStaff({
            doctor_id: doctorId,
            staff_id: sId,
            check_in: isToday ? null : `${selectedDate}T09:00:00+05:30`,
            shift_id: shiftIdToUse,
            remarks: 'Marked via bulk check-in',
          });
          count++;
        } catch {
          // Ignore
        }
      }

      Swal.fire({
        icon: 'success',
        title: 'Bulk Check-In Completed',
        text: `Checked in ${count} staff members successfully.`,
        timer: 2000,
        showConfirmButton: false,
      });

      loadDailyData(true);
    }
  };

  // 8. Apply for Leave
  const handleApplyLeaveSubmit = async (e) => {
    e.preventDefault();
    if (!leaveFormData.staff_id || !leaveFormData.start_date || !leaveFormData.end_date || !leaveFormData.reason) {
      Swal.fire('Incomplete Form', 'Please fill in all required fields.', 'warning');
      return;
    }

    try {
      const res = await applyForLeave({
        doctor_id: doctorId,
        staff_id: leaveFormData.staff_id,
        start_date: leaveFormData.start_date,
        end_date: leaveFormData.end_date,
        reason: leaveFormData.reason,
      });

      if (res && res.success) {
        Swal.fire({
          icon: 'success',
          title: 'Leave Submitted',
          text: 'Leave application submitted successfully.',
          timer: 2000,
          showConfirmButton: false,
        });

        setIsApplyLeaveOpen(false);
        setLeaveFormData({
          staff_id: '',
          start_date: dayjs().format('YYYY-MM-DD'),
          end_date: dayjs().add(1, 'day').format('YYYY-MM-DD'),
          reason: '',
        });

        loadAllLeaveRequests();
      }
    } catch (err) {
      console.error('Error applying leave:', err);
      Swal.fire('Failed', err.response?.data?.message || err.message || 'Could not submit leave', 'error');
    }
  };

  // 9. Review Leave or Official Duty (Approve / Reject)
  const handleReviewLeave = async (leave, status) => {
    const isApprove = status === 'approved';
    const isOD = leave.request_type === 'official_duty';
    const titleLabel = isOD ? 'Official Duty' : 'Leave Request';

    const { value: remarks } = await Swal.fire({
      title: `${isApprove ? 'Approve' : 'Reject'} ${titleLabel}?`,
      html: `For <b>${leave.staff_name || 'Staff'}</b>${leave.shift_name ? `<br/><span class="text-xs text-indigo-600 font-semibold">Shift: ${leave.shift_name}</span>` : ''
        }<br/><span class="text-xs text-gray-500">From <b>${leave.start_date}</b> to <b>${leave.end_date}</b></span>`,
      input: 'text',
      inputLabel: `${isApprove ? 'Approval Notes' : 'Rejection Reason'} (Optional)`,
      inputPlaceholder: isApprove ? 'Approved' : 'Duty shortage',
      showCancelButton: true,
      confirmButtonText: isApprove ? 'Yes, Approve' : 'Yes, Reject',
      confirmButtonColor: isApprove ? '#059669' : '#ef4444',
      cancelButtonColor: '#6b7280',
    });

    if (remarks !== undefined) {
      try {
        const res = await reviewLeaveRequest(leave._id, {
          status,
          reviewed_by: doctorId,
          remarks,
        });

        if (res && res.success) {
          Swal.fire({
            icon: 'success',
            title: `${titleLabel} ${isApprove ? 'Approved' : 'Rejected'}`,
            timer: 1800,
            showConfirmButton: false,
            toast: true,
            position: 'top-end',
          });

          setLeaveRequests((prev) =>
            prev.map((l) => (l._id === leave._id ? { ...l, status, review_remarks: remarks, reviewed_by: doctorId } : l))
          );
        }
      } catch (err) {
        console.error('Error reviewing request:', err);
        Swal.fire('Action Failed', err.response?.data?.message || err.message || 'Error reviewing request', 'error');
      }
    }
  };

  // 10. Open Staff History Modal
  const handleOpenStaffHistory = async (staff) => {
    setSelectedStaffForHistory(staff);
    setHistoryLoading(true);

    try {
      const sId = getStaffId(staff);
      const res = await fetchStaffAttendanceHistory(
        sId,
        doctorId,
        historyDateRange.startDate,
        historyDateRange.endDate
      );

      if (res && res.data) {
        setStaffHistoryRecords(res.data);
      } else {
        setStaffHistoryRecords([]);
      }
    } catch (err) {
      console.error('Failed to load staff history:', err);
      setStaffHistoryRecords([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  // 11. Export Daily to Excel (exports each shift record including multi-shift and overnight/24h shifts)
  const handleExportDailyExcel = () => {
    const exportData = [];
    let counter = 1;

    staffList.forEach((staff) => {
      const sId = getStaffId(staff);
      const records = staffRecordsMap[sId] || [];

      if (records.length === 0) {
        exportData.push({
          '#': counter++,
          'Staff Name': staff.name || '--',
          'Staff ID': sId,
          Role: staff.role || '--',
          Shift: staff.shift_name || '--',
          Date: selectedDate,
          'Overnight / 24h': 'No',
          Status: 'Not Checked In',
          'Check-In': '--',
          'Check-Out': '--',
          'Working Duration': '00h 00m',
          Remarks: '',
        });
      } else {
        records.forEach((rec, idx) => {
          const duration = computeWorkingHours(rec.check_in, rec.check_out);
          const overnight = isOvernightRecord(rec, selectedDate);
          let statusText = 'Not Checked In';
          if (!rec.check_out) {
            statusText = overnight ? 'On Duty (Overnight)' : 'On Duty (Active)';
          } else {
            statusText = overnight ? 'Completed (Overnight)' : 'Completed';
          }

          const shiftLabel =
            rec.shift_name || (records.length > 1 ? `Shift ${idx + 1}` : staff.shift_name || '--');

          exportData.push({
            '#': counter++,
            'Staff Name': staff.name || '--',
            'Staff ID': sId,
            Role: staff.role || '--',
            Shift: shiftLabel,
            Date: rec.date || selectedDate,
            'Overnight / 24h': overnight ? 'Yes' : 'No',
            Status: statusText,
            'Check-In': rec.check_in
              ? dayjs(rec.check_in).format(overnight ? 'DD MMM, hh:mm A' : 'hh:mm A')
              : '--',
            'Check-Out': rec.check_out
              ? dayjs(rec.check_out).format(overnight ? 'DD MMM, hh:mm A' : 'hh:mm A')
              : '--',
            'Working Duration': duration ? duration.text : '00h 00m',
            Remarks: rec.remarks || '',
          });
        });
      }
    });

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Daily Attendance');
    const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const data = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    saveAs(data, `Attendance_${selectedDate}.xlsx`);
  };

  // 12. Export Monthly to Excel
  const handleExportMonthlyExcel = () => {
    const exportData = staffList.map((staff, idx) => {
      const sId = getStaffId(staff);
      const summary = monthlySummaries[sId] || {};
      const totalDays = summary.total_days || 0;
      const present = summary.present || 0;
      const totalHours = summary.total_hours || 0;
      const incomplete = summary.incomplete_checkouts || 0;
      const avgHours = totalDays > 0 ? totalHours / totalDays : 0;
      const rate = totalDays > 0 ? `${Math.round((present / totalDays) * 100)}%` : '0%';

      return {
        '#': idx + 1,
        'Staff Name': staff.name || '--',
        'Staff ID': sId,
        Role: staff.role || '--',
        Month: selectedMonth,
        'Total Days Logged': totalDays,
        'Present Days': present,
        'Incomplete Check-Outs': incomplete,
        'Total Work Hours': formatDecimalHours(totalHours),
        'Avg Hours / Day': formatDecimalHours(avgHours),
        'Attendance Rate': rate,
      };
    });

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Monthly Summary');
    const excelBuffer = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const data = new Blob([excelBuffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    saveAs(data, `Attendance_Summary_${selectedMonth}.xlsx`);
  };

  const getInitials = (name) => {
    return name
      ? name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .substring(0, 2)
        .toUpperCase()
      : '??';
  };

  return (
    <div className="w-full p-4 sm:p-6 bg-slate-50 min-h-screen font-sans">
      {/* Top Header Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200/80 p-5 mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-md shadow-emerald-500/20 shrink-0">
              <CalendarCheck className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
                  Staff Attendance & Hours Tracker
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Check-In / Check-Out
                </span>
              </div>
              <p className="text-sm text-gray-500 mt-1">
                Log real-time staff check-in and check-out, track hours worked, and approve leave requests.
              </p>
              {doctorId && (
                <div className="flex items-center gap-2 mt-2 text-xs text-gray-400">
                  <span>Doctor ID:</span>
                  <code className="bg-gray-100 text-gray-700 px-2 py-0.5 rounded font-mono border border-gray-200">
                    {doctorId}
                  </code>
                </div>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 flex-wrap self-start md:self-center shrink-0">
            <button
              onClick={() => loadDailyData(true)}
              disabled={refreshing || loading}
              title="Refresh Data"
              className="p-2.5 text-gray-600 hover:text-emerald-700 bg-gray-50 hover:bg-emerald-50 border border-gray-200 rounded-xl transition-all duration-200 active:scale-95 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-emerald-600' : ''}`} />
            </button>

            <Link
              to="/salary"
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 text-sm font-semibold rounded-xl shadow-xs transition active:scale-95"
            >
              <IndianRupee className="w-4 h-4" />
              <span>Salary & Payroll</span>
            </Link>

            <button
              onClick={() => setIsApplyLeaveOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-300 text-sm font-semibold rounded-xl shadow-xs transition active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Apply Leave</span>
            </button>

            {activeTab === 'daily' && (
              <button
                onClick={handleExportDailyExcel}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl shadow-md shadow-emerald-600/25 transition active:scale-95"
              >
                <Download className="w-4 h-4" />
                <span>Export Daily</span>
              </button>
            )}

            {activeTab === 'summary' && (
              <button
                onClick={handleExportMonthlyExcel}
                className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl shadow-md shadow-emerald-600/25 transition active:scale-95"
              >
                <Download className="w-4 h-4" />
                <span>Export Monthly</span>
              </button>
            )}
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-gray-200 mt-6 -mb-5 px-1 gap-6 overflow-x-auto">
          <button
            onClick={() => setActiveTab('daily')}
            className={`pb-3.5 text-sm font-bold flex items-center gap-2 border-b-2 transition-all whitespace-nowrap ${activeTab === 'daily'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
          >
            <Timer className="w-4 h-4" />
            <span>Daily Attendance & Check-In</span>
            <span className="ml-1 px-2 py-0.5 rounded-full text-xs bg-gray-100 text-gray-700 font-semibold">
              {staffList.length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('leaves')}
            className={`pb-3.5 text-sm font-bold flex items-center gap-2 border-b-2 transition-all whitespace-nowrap ${activeTab === 'leaves'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
          >
            <Briefcase className="w-4 h-4" />
            <span>Leave Requests</span>
            {pureLeaveRequests.filter((l) => l.status === 'pending').length > 0 && (
              <span className="ml-1 px-2 py-0.5 rounded-full text-xs bg-amber-500 text-white font-bold animate-pulse">
                {pureLeaveRequests.filter((l) => l.status === 'pending').length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('duty')}
            className={`pb-3.5 text-sm font-bold flex items-center gap-2 border-b-2 transition-all whitespace-nowrap ${activeTab === 'duty'
              ? 'border-indigo-600 text-indigo-700'
              : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Official Duty (OD)</span>
            {officialDutyRequests.filter((l) => l.status === 'pending').length > 0 && (
              <span className="ml-1 px-2 py-0.5 rounded-full text-xs bg-indigo-600 text-white font-bold animate-pulse">
                {officialDutyRequests.filter((l) => l.status === 'pending').length}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('summary')}
            className={`pb-3.5 text-sm font-bold flex items-center gap-2 border-b-2 transition-all whitespace-nowrap ${activeTab === 'summary'
              ? 'border-emerald-600 text-emerald-700'
              : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
          >
            <FileText className="w-4 h-4" />
            <span>Monthly Summary & Hours</span>
          </button>
        </div>
      </div>

      {/* ERROR BANNER */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 p-4 rounded-xl mb-6 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h4 className="text-sm font-semibold">Error Loading Attendance</h4>
            <p className="text-xs text-red-700 mt-0.5">{error}</p>
          </div>
          <button
            onClick={() => loadDailyData(true)}
            className="text-xs font-semibold underline hover:no-underline text-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {/* ================= TAB 1: DAILY ATTENDANCE ================= */}
      {activeTab === 'daily' && (
        <div className="space-y-6">
          {/* KPI Stats Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            {/* Total Staff */}
            <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Total Staff</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{dailyStats.total}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-gray-100 text-gray-600 flex items-center justify-center">
                <Layers className="w-5 h-5" />
              </div>
            </div>

            {/* Currently On Duty */}
            <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-emerald-600 uppercase tracking-wider">Active On Duty</p>
                <p className="text-2xl font-bold text-emerald-600 mt-1">{dailyStats.onDuty}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                <LogIn className="w-5 h-5" />
              </div>
            </div>

            {/* Shift Completed */}
            <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-teal-600 uppercase tracking-wider">Checked Out</p>
                <p className="text-2xl font-bold text-teal-600 mt-1">{dailyStats.completed}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
                <LogOut className="w-5 h-5" />
              </div>
            </div>

            {/* Not Checked In */}
            <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-xs flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Not Checked In</p>
                <p className="text-2xl font-bold text-slate-700 mt-1">{dailyStats.notCheckedIn}</p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center">
                <AlertCircle className="w-5 h-5" />
              </div>
            </div>

            {/* Total Work Hours Logged Today */}
            <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-xs flex items-center justify-between col-span-2 lg:col-span-1">
              <div>
                <p className="text-xs font-medium text-indigo-600 uppercase tracking-wider">Hours Logged</p>
                <p className="text-xl font-bold text-indigo-600 mt-1">
                  {dailyStats.totalHours}
                </p>
              </div>
              <div className="w-10 h-10 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center">
                <Clock className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Date Picker Toolbar */}
          <div className="bg-white rounded-xl border border-gray-200/80 p-4 shadow-xs flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 w-full md:w-auto">
              <div className="relative">
                <Calendar className="w-4 h-4 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="pl-9 pr-3 py-2 text-sm font-semibold bg-gray-50 focus:bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition"
                />
              </div>

              <button
                onClick={() => setSelectedDate(dayjs().format('YYYY-MM-DD'))}
                className={`px-3 py-2 text-xs font-semibold rounded-xl border transition ${selectedDate === dayjs().format('YYYY-MM-DD')
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                  }`}
              >
                Today
              </button>

              <button
                onClick={() => setSelectedDate(dayjs().subtract(1, 'day').format('YYYY-MM-DD'))}
                className={`px-3 py-2 text-xs font-semibold rounded-xl border transition ${selectedDate === dayjs().subtract(1, 'day').format('YYYY-MM-DD')
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                  }`}
              >
                Yesterday
              </button>

              <span className="hidden lg:inline text-xs font-medium text-gray-400 pl-2">
                {dayjs(selectedDate).format('dddd, DD MMMM YYYY')}
              </span>
            </div>

            {/* Quick Bulk Action */}
            <div className="flex items-center gap-3 w-full md:w-auto justify-end">
              {dailyStats.notCheckedIn > 0 && (
                <button
                  onClick={handleBulkCheckIn}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold rounded-xl transition shadow-xs active:scale-95"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Check In All Remaining ({dailyStats.notCheckedIn})</span>
                </button>
              )}
            </div>
          </div>

          {/* Active Overnight Shifts Banner (Staff checked in previous evening, checking out this morning) */}
          {activeOvernightList.length > 0 && (
            <div className="bg-indigo-50/90 border border-indigo-200 rounded-2xl p-4 shadow-xs space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-xs shrink-0">
                    <Moon className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-indigo-950 flex items-center gap-2">
                      <span>Active Overnight Shifts</span>
                      <span className="px-2 py-0.5 text-[11px] font-bold bg-indigo-200/80 text-indigo-900 rounded-full">
                        {activeOvernightList.length} on duty
                      </span>
                    </h3>
                    <p className="text-xs text-indigo-700">
                      Checked in on {formatShortDate(dayjs(selectedDate).subtract(1, 'day').format('YYYY-MM-DD'))} evening — ready for morning check-out today ({formatShortDate(selectedDate)}).
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {activeOvernightList.map(({ staff, record }) => {
                  const sId = getStaffId(staff);
                  const elapsed = computeWorkingHours(record.check_in, null);
                  const busy = actionLoadingId === sId;
                  return (
                    <div
                      key={record._id || sId}
                      className="bg-white border border-indigo-200/80 rounded-xl p-3 flex items-center justify-between gap-3 shadow-2xs"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-gray-900 truncate">{staff.name || record.staff_name || 'Staff'}</p>
                        <p className="text-[11px] text-indigo-700 font-medium mt-0.5">
                          In: {formatShortDate(record.check_in || record.date)}, {formatTime(record.check_in)}
                        </p>
                        <p className="text-[10px] text-gray-500 mt-0.5">
                          Elapsed: <span className="font-bold text-indigo-700">{elapsed.text}</span>
                        </p>
                      </div>
                      <button
                        onClick={() => openCheckOutModal(staff, record)}
                        disabled={busy}
                        className="shrink-0 inline-flex items-center gap-1 px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold transition shadow-xs active:scale-95 disabled:opacity-50"
                      >
                        {busy ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
                        <span>Check Out</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Search & Filter Toolbar */}
          <div className="bg-white rounded-xl border border-gray-200/80 p-3.5 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
            {/* Search */}
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search staff by name, role or ID..."
                className="w-full pl-10 pr-9 py-2 text-sm bg-gray-50 focus:bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 transition"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 p-1"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {/* Filter Pills */}
            <div className="flex items-center bg-gray-100 p-1 rounded-lg text-xs font-medium text-gray-600 overflow-x-auto w-full sm:w-auto">
              <button
                onClick={() => setFilterMode('all')}
                className={`px-3 py-1.5 rounded-md transition whitespace-nowrap ${filterMode === 'all' ? 'bg-white text-emerald-700 shadow-xs font-semibold' : 'hover:text-gray-900'
                  }`}
              >
                All ({staffList.length})
              </button>
              <button
                onClick={() => setFilterMode('on_duty')}
                className={`px-3 py-1.5 rounded-md transition whitespace-nowrap ${filterMode === 'on_duty' ? 'bg-white text-emerald-700 shadow-xs font-semibold' : 'hover:text-gray-900'
                  }`}
              >
                On Duty ({dailyStats.onDuty})
              </button>
              <button
                onClick={() => setFilterMode('completed')}
                className={`px-3 py-1.5 rounded-md transition whitespace-nowrap ${filterMode === 'completed' ? 'bg-white text-teal-700 shadow-xs font-semibold' : 'hover:text-gray-900'
                  }`}
              >
                Completed ({dailyStats.completed})
              </button>
              <button
                onClick={() => setFilterMode('not_checked_in')}
                className={`px-3 py-1.5 rounded-md transition whitespace-nowrap ${filterMode === 'not_checked_in' ? 'bg-white text-slate-700 shadow-xs font-semibold' : 'hover:text-gray-900'
                  }`}
              >
                Not Checked In ({dailyStats.notCheckedIn})
              </button>
            </div>
          </div>

          {/* Daily Staff List */}
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="bg-white rounded-xl p-4 border border-gray-200 animate-pulse flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full bg-gray-200" />
                    <div className="space-y-2">
                      <div className="h-4 w-32 bg-gray-200 rounded" />
                      <div className="h-3 w-20 bg-gray-100 rounded" />
                    </div>
                  </div>
                  <div className="h-8 w-48 bg-gray-100 rounded-lg" />
                </div>
              ))}
            </div>
          ) : filteredStaff.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center max-w-md mx-auto shadow-xs">
              <UserX className="w-12 h-12 text-gray-400 mx-auto mb-3" />
              <h3 className="text-base font-bold text-gray-900">No Staff Found</h3>
              <p className="text-xs text-gray-500 mt-1">
                {staffList.length === 0
                  ? 'No staff members registered in your clinic yet. Add staff under the Staff menu.'
                  : 'Try adjusting your search query or filter.'}
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                      <th className="py-3.5 px-4">Staff Member</th>
                      {/* <th className="py-3.5 px-4">Staff ID</th> */}
                      <th className="py-3.5 px-4">Role & Speciality</th>
                      <th className="py-3.5 px-4">Status Today</th>
                      <th className="py-3.5 px-4">Check-In Time</th>
                      <th className="py-3.5 px-4">Check-Out Time</th>
                      <th className="py-3.5 px-4">Hours Logged</th>
                      <th className="py-3.5 px-4 text-center">Attendance Action</th>
                      <th className="py-3.5 px-4 text-right">History</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredStaff.map((staff) => {
                      const sId = getStaffId(staff);
                      const records = staffRecordsMap[sId] || [];
                      const activeRecord = records.find((r) => !r.check_out);
                      const completedRecords = records.filter((r) => !!r.check_out);
                      const isCheckedIn = records.length > 0;
                      const isOnDuty = !!activeRecord;
                      const isCompleted = isCheckedIn && !isOnDuty;
                      const isCarryover = records.some((r) => r._isOvernightCarryover);
                      const prevCompletedOvernight = completedOvernightTodayMap[sId];
                      const isActionBusy = actionLoadingId === sId;

                      const attendedShiftIds = new Set(records.map((r) => r.shift_id).filter(Boolean));
                      const remainingShifts = shifts.filter((s) => !attendedShiftIds.has(s._id));

                      // Calculate combined total minutes for all shifts worked today
                      let totalStaffMinutes = 0;
                      records.forEach((r) => {
                        if (!r.check_out) {
                          totalStaffMinutes += computeWorkingHours(r.check_in, null).minutes;
                        } else {
                          totalStaffMinutes += computeWorkingHours(r.check_in, r.check_out).minutes;
                        }
                      });

                      return (
                        <tr
                          key={sId}
                          className={`hover:bg-slate-50/80 transition-colors ${isCarryover ? 'bg-indigo-50/30' : ''}`}
                        >
                          {/* Staff Name & Avatar */}
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-emerald-50 border border-emerald-100 text-emerald-700 flex items-center justify-center font-bold text-sm shrink-0">
                                {staff.imageUrl ? (
                                  <img
                                    src={staff.imageUrl}
                                    alt={staff.name}
                                    className="w-full h-full rounded-full object-cover"
                                  />
                                ) : (
                                  getInitials(staff.name)
                                )}
                              </div>
                              <div>
                                <p className="font-bold text-gray-900 leading-tight">{staff.name || 'Unnamed'}</p>
                                <p className="text-xs text-gray-400 mt-0.5">{staff.phone || staff.email || '--'}</p>
                              </div>
                            </div>
                          </td>

                          {/* Staff ID */}
                          {/* <td className="py-3.5 px-4 text-xs font-mono font-medium text-gray-600">
                            {sId}
                          </td> */}

                          {/* Role */}
                          <td className="py-3.5 px-4">
                            <span className="inline-block px-2.5 py-0.5 rounded-md text-xs font-semibold bg-gray-100 text-gray-700 capitalize">
                              {staff.role || 'Staff'}
                            </span>
                            {staff.speciality && (
                              <p className="text-xs text-gray-400 mt-0.5">{staff.speciality}</p>
                            )}
                            {staff.shift_name && (
                              <p className="text-[10px] text-teal-600 font-medium mt-0.5" title="Assigned Default Shift">
                                Default: {staff.shift_name}
                              </p>
                            )}
                          </td>

                          {/* Status Badge */}
                          <td className="py-3.5 px-4">
                            <div className="flex flex-col items-start gap-1">
                              {isOnDuty ? (
                                <>
                                  <span
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${isOvernightRecord(activeRecord, selectedDate)
                                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                      : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      }`}
                                  >
                                    {isOvernightRecord(activeRecord, selectedDate) ? (
                                      <Moon className="w-3 h-3 text-indigo-600" />
                                    ) : (
                                      <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                                    )}
                                    <span>
                                      {isOvernightRecord(activeRecord, selectedDate)
                                        ? 'Overnight (On Duty)'
                                        : 'Active (On Duty)'}
                                    </span>
                                  </span>
                                  {activeRecord.shift_name && (
                                    <span className="text-[11px] font-bold text-slate-700">
                                      {activeRecord.shift_name}
                                    </span>
                                  )}
                                  {completedRecords.length > 0 && (
                                    <span className="text-[10px] text-teal-700 bg-teal-50 border border-teal-100 px-1.5 py-0.5 rounded-md font-medium">
                                      +{completedRecords.length} completed earlier
                                    </span>
                                  )}
                                </>
                              ) : isCompleted ? (
                                <>
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border bg-teal-50 text-teal-700 border-teal-200">
                                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" />
                                      <span>
                                        {records.length > 1
                                          ? `${records.length} Shifts Completed`
                                          : 'Shift Completed'}
                                      </span>
                                    </span>
                                    {records.some((r) => isOvernightRecord(r, selectedDate)) && (
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                        <Moon className="w-2.5 h-2.5" /> Overnight
                                      </span>
                                    )}
                                  </div>
                                  {records.length > 1 ? (
                                    <div className="flex items-center gap-1 flex-wrap mt-0.5">
                                      {records.map((r, i) => (
                                        <span
                                          key={r._id || i}
                                          className="text-[10px] font-semibold text-slate-600 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded"
                                          title={`${r.shift_name || 'Shift'}: ${formatTime(r.check_in)} - ${formatTime(r.check_out)}`}
                                        >
                                          {r.shift_name || `Shift ${i + 1}`}
                                        </span>
                                      ))}
                                    </div>
                                  ) : (
                                    records[0].shift_name && (
                                      <span className="text-[11px] text-slate-500 font-medium">
                                        {records[0].shift_name}
                                      </span>
                                    )
                                  )}
                                </>
                              ) : (
                                <>
                                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border bg-gray-50 text-gray-500 border-gray-200">
                                    <span className="w-2 h-2 rounded-full bg-gray-400" />
                                    <span>Not Checked In</span>
                                  </span>
                                  {prevCompletedOvernight && (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-indigo-700 bg-indigo-50 border border-indigo-100 px-2 py-0.5 rounded-md">
                                      <Moon className="w-2.5 h-2.5" />
                                      Prev overnight ended {formatTime(prevCompletedOvernight.check_out)}
                                    </span>
                                  )}
                                </>
                              )}
                            </div>
                          </td>

                          {/* Check-In Time */}
                          <td className="py-3.5 px-4 text-xs text-gray-700 font-medium">
                            {records.length === 0 ? (
                              <span className="text-gray-400">--</span>
                            ) : records.length === 1 ? (
                              <div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-gray-800">{formatTime(records[0].check_in)}</span>
                                  {getRecordCheckInDate(records[0]) && getRecordCheckInDate(records[0]) !== selectedDate && (
                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-700">
                                      {formatShortDate(getRecordCheckInDate(records[0]))}
                                    </span>
                                  )}
                                </div>
                                {records[0].remarks && (
                                  <p className="text-[11px] text-gray-400 italic truncate max-w-xs">
                                    "{records[0].remarks}"
                                  </p>
                                )}
                              </div>
                            ) : (
                              <div className="space-y-1">
                                {records.map((r, i) => {
                                  const inD = getRecordCheckInDate(r);
                                  const hasDiff = inD && inD !== selectedDate;
                                  return (
                                    <div key={r._id || i} className="flex items-center gap-1.5 flex-wrap">
                                      <span className="font-semibold text-slate-500 text-[10px] uppercase w-12 truncate" title={r.shift_name}>
                                        {r.shift_name ? r.shift_name.split(' ')[0] : `S${i + 1}`}:
                                      </span>
                                      <span className="font-bold text-gray-800">{formatTime(r.check_in)}</span>
                                      {hasDiff && (
                                        <span className="px-1 py-0.2 rounded text-[9px] font-bold bg-indigo-100 text-indigo-700">
                                          {formatShortDate(inD)}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>

                          {/* Check-Out Time */}
                          <td className="py-3.5 px-4 text-xs text-gray-700 font-medium">
                            {records.length === 0 ? (
                              <span className="text-gray-400">--</span>
                            ) : records.length === 1 ? (
                              records[0].check_out ? (
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-bold text-gray-800">{formatTime(records[0].check_out)}</span>
                                  {getRecordCheckInDate(records[0]) &&
                                    getRecordCheckOutDate(records[0]) &&
                                    getRecordCheckInDate(records[0]) !== getRecordCheckOutDate(records[0]) && (
                                      <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-700">
                                        +1d ({formatShortDate(getRecordCheckOutDate(records[0]))})
                                      </span>
                                    )}
                                </div>
                              ) : (
                                <span
                                  className={`text-xs italic font-medium ${isOvernightRecord(records[0], selectedDate)
                                    ? 'text-indigo-600'
                                    : 'text-amber-600'
                                    }`}
                                >
                                  {isOvernightRecord(records[0], selectedDate)
                                    ? 'On overnight shift'
                                    : 'Currently on shift'}
                                </span>
                              )
                            ) : (
                              <div className="space-y-1">
                                {records.map((r, i) => {
                                  const inD = getRecordCheckInDate(r);
                                  const outD = getRecordCheckOutDate(r);
                                  const crossed = inD && outD && inD !== outD;
                                  const isOutOvernight = isOvernightRecord(r, selectedDate);
                                  return (
                                    <div key={r._id || i} className="flex items-center gap-1.5 flex-wrap">
                                      {r.check_out ? (
                                        <>
                                          <span className="font-bold text-gray-800">{formatTime(r.check_out)}</span>
                                          {crossed && (
                                            <span className="px-1 py-0.2 rounded text-[9px] font-bold bg-indigo-100 text-indigo-700">
                                              +1d
                                            </span>
                                          )}
                                        </>
                                      ) : (
                                        <span
                                          className={`text-[11px] font-bold ${isOutOvernight ? 'text-indigo-600' : 'text-amber-600'
                                            }`}
                                        >
                                          {isOutOvernight ? 'On overnight' : 'Active'}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </td>

                          {/* Working Duration */}
                          <td className="py-3.5 px-4 text-xs">
                            {records.length === 0 ? (
                              <span className="text-gray-400">--</span>
                            ) : records.length === 1 ? (
                              (() => {
                                const dur = computeWorkingHours(records[0].check_in, records[0].check_out);
                                return (
                                  <div>
                                    <span className="font-bold text-emerald-700">{dur.text}</span>
                                    {dur.isActive ? (
                                      <span className="block text-[10px] text-gray-400 font-medium">in progress</span>
                                    ) : (
                                      dur.minutes === 24 * 60 && (
                                        <span className="block text-[10px] text-purple-600 font-bold">24h shift</span>
                                      )
                                    )}
                                  </div>
                                );
                              })()
                            ) : (
                              <div>
                                <span className="font-bold text-emerald-700">
                                  {formatDurationFromMinutes(totalStaffMinutes)}
                                </span>
                                <span className="block text-[10px] text-gray-400 font-medium">
                                  {records.length} shifts combined
                                </span>
                              </div>
                            )}
                          </td>

                          {/* Attendance Action Button (Admin Mark / Check-In / Check-Out / Edit) */}
                          <td className="py-3.5 px-4 text-center">
                            {!isCheckedIn ? (
                              <button
                                onClick={() => openMarkAttendanceModal(staff)}
                                disabled={isActionBusy}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-xs active:scale-95 disabled:opacity-50"
                                title="Mark Check-In / Check-Out with Date & Time"
                              >
                                {isActionBusy ? (
                                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <LogIn className="w-3.5 h-3.5" />
                                )}
                                <span>Mark / Check In</span>
                              </button>
                            ) : isOnDuty ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  onClick={() => openCheckOutModal(staff, activeRecord)}
                                  disabled={isActionBusy}
                                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-white rounded-xl text-xs font-bold transition shadow-xs active:scale-95 disabled:opacity-50 ${isOvernightRecord(activeRecord, selectedDate)
                                    ? 'bg-indigo-600 hover:bg-indigo-700'
                                    : 'bg-amber-600 hover:bg-amber-700'
                                    }`}
                                  title="Select Check-Out Date & Time"
                                >
                                  {isActionBusy ? (
                                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <LogOut className="w-3.5 h-3.5" />
                                  )}
                                  <span>
                                    {isOvernightRecord(activeRecord, selectedDate)
                                      ? 'Check Out (Overnight)'
                                      : 'Check Out'}
                                  </span>
                                </button>
                                <button
                                  onClick={() => openEditAttendanceModal(staff, activeRecord)}
                                  title="Edit Check-In / Shift / Time"
                                  className="p-1.5 text-gray-400 hover:text-teal-700 hover:bg-teal-50 rounded-lg transition border border-transparent hover:border-teal-200"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5 flex-wrap justify-center">
                                {remainingShifts.length > 0 ? (
                                  <button
                                    onClick={() => openMarkAttendanceModal(staff)}
                                    disabled={isActionBusy}
                                    className="inline-flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-xs active:scale-95 disabled:opacity-50"
                                    title="Check in for another shift today"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>New Shift</span>
                                  </button>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-gray-500 bg-gray-100 rounded-lg">
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>All Shifts Done</span>
                                  </span>
                                )}

                                {records.length === 1 ? (
                                  <button
                                    onClick={() => openEditAttendanceModal(staff, records[0])}
                                    title="Edit Check-In / Check-Out Date & Time"
                                    className="p-1.5 text-gray-400 hover:text-teal-700 hover:bg-teal-50 rounded-lg transition border border-transparent hover:border-teal-200"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                ) : (
                                  <div className="relative group">
                                    <button
                                      title="Edit Shifts"
                                      className="p-1.5 text-gray-500 hover:text-teal-700 hover:bg-teal-50 rounded-lg transition border border-gray-200 hover:border-teal-300 flex items-center gap-1 text-[11px] font-bold"
                                    >
                                      <Edit3 className="w-3.5 h-3.5 text-teal-600" />
                                      <span>Edit</span>
                                    </button>
                                    <div className="hidden group-hover:block absolute right-0 z-20 mt-1 w-52 bg-white border border-slate-200 rounded-xl shadow-lg p-1.5 text-left">
                                      <p className="text-[10px] font-bold text-slate-400 uppercase px-2 py-1">
                                        Select Shift to Edit
                                      </p>
                                      {records.map((r, idx) => (
                                        <button
                                          key={r._id || idx}
                                          onClick={() => openEditAttendanceModal(staff, r)}
                                          className="w-full text-left px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-teal-50 hover:text-teal-800 rounded-lg transition flex items-center justify-between"
                                        >
                                          <span className="truncate">{r.shift_name || `Shift ${idx + 1}`}</span>
                                          <span className="text-[10px] text-slate-400 ml-1 shrink-0">
                                            {formatTime(r.check_in)}
                                          </span>
                                        </button>
                                      ))}
                                    </div>
                                  </div>
                                )}
                              </div>
                            )}
                          </td>

                          {/* History */}
                          <td className="py-3.5 px-4 text-right">
                            <button
                              onClick={() => handleOpenStaffHistory(staff)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition"
                              title="View Staff History"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>History</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 2: LEAVE MANAGEMENT ================= */}
      {activeTab === 'leaves' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-gray-200/80 p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-bold text-gray-500 uppercase tracking-wider mr-1">Status:</span>
              <div className="flex items-center bg-gray-100 p-1 rounded-lg text-xs font-medium text-gray-600">
                <button
                  onClick={() => {
                    setLeaveFilter('all');
                    setLeavePage(1);
                  }}
                  className={`px-3 py-1.5 rounded-md transition ${leaveFilter === 'all' ? 'bg-white text-emerald-700 shadow-xs font-semibold' : 'hover:text-gray-900'
                    }`}
                >
                  All ({pureLeaveRequests.length})
                </button>
                <button
                  onClick={() => {
                    setLeaveFilter('pending');
                    setLeavePage(1);
                  }}
                  className={`px-3 py-1.5 rounded-md transition ${leaveFilter === 'pending'
                    ? 'bg-white text-amber-700 shadow-xs font-semibold'
                    : 'hover:text-gray-900'
                    }`}
                >
                  Pending ({pureLeaveRequests.filter((l) => l.status === 'pending').length})
                </button>
                <button
                  onClick={() => {
                    setLeaveFilter('approved');
                    setLeavePage(1);
                  }}
                  className={`px-3 py-1.5 rounded-md transition ${leaveFilter === 'approved'
                    ? 'bg-white text-emerald-700 shadow-xs font-semibold'
                    : 'hover:text-gray-900'
                    }`}
                >
                  Approved ({pureLeaveRequests.filter((l) => l.status === 'approved').length})
                </button>
                <button
                  onClick={() => {
                    setLeaveFilter('rejected');
                    setLeavePage(1);
                  }}
                  className={`px-3 py-1.5 rounded-md transition ${leaveFilter === 'rejected' ? 'bg-white text-red-700 shadow-xs font-semibold' : 'hover:text-gray-900'
                    }`}
                >
                  Rejected ({pureLeaveRequests.filter((l) => l.status === 'rejected').length})
                </button>
              </div>

              {/* Quick Jump to Official Duty */}
              <button
                onClick={() => setActiveTab('duty')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-3 py-1.5 rounded-lg transition"
                title="Switch to Official Duty requests"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Official Duty ({officialDutyRequests.length})</span>
              </button>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-60">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={leaveSearch}
                  onChange={(e) => {
                    setLeaveSearch(e.target.value);
                    setLeavePage(1);
                  }}
                  placeholder="Search staff, reason..."
                  className="w-full pl-9 pr-7 py-1.5 text-xs bg-gray-50 focus:bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
                {leaveSearch && (
                  <button
                    onClick={() => {
                      setLeaveSearch('');
                      setLeavePage(1);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <button
                onClick={() => setIsApplyLeaveOpen(true)}
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm transition active:scale-95 whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Apply Leave</span>
              </button>
            </div>
          </div>

          {leaveLoading ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-gray-200">
              <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin mx-auto mb-2" />
              <p className="text-sm text-gray-500">Loading leave applications...</p>
            </div>
          ) : pureLeaveRequests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center max-w-md mx-auto shadow-xs">
              <Briefcase className="w-12 h-12 text-gray-400 mx-auto mb-3" />
              <h3 className="text-base font-bold text-gray-900">No Leave Requests</h3>
              <p className="text-xs text-gray-500 mt-1">
                No personal or medical leave requests found. Official Duty requests are filtered separately under the Official Duty tab.
              </p>
              <button
                onClick={() => setIsApplyLeaveOpen(true)}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white text-xs font-bold rounded-xl shadow-xs"
              >
                <Plus className="w-4 h-4" />
                <span>Submit Leave</span>
              </button>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                      <th className="py-3.5 px-4">Staff Member</th>
                      <th className="py-3.5 px-4">Duration</th>
                      <th className="py-3.5 px-4">Days</th>
                      <th className="py-3.5 px-4">Reason & Source</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Review Notes</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredLeaves.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-gray-400 text-xs">
                          No leave requests match your search or filter criteria.
                        </td>
                      </tr>
                    ) : (
                      paginatedLeaves.map((leave) => {
                        const start = dayjs(leave.start_date);
                        const end = dayjs(leave.end_date);
                        const dayCount = end.diff(start, 'day') + 1;
                        const isPending = leave.status === 'pending';
                        const isWhatsApp = !!leave.whatsapp_message_id;

                        return (
                          <tr key={leave._id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3.5 px-4">
                              <p className="font-bold text-gray-900">{leave.staff_name || 'Staff'}</p>
                              <p className="text-xs text-gray-400 font-mono">ID: {leave.staff_id}</p>
                            </td>

                            <td className="py-3.5 px-4 text-xs font-medium text-gray-800">
                              {start.format('DD MMM YYYY')} to {end.format('DD MMM YYYY')}
                            </td>

                            <td className="py-3.5 px-4 text-xs font-bold text-gray-700">
                              {dayCount} {dayCount > 1 ? 'days' : 'day'}
                            </td>

                            <td className="py-3.5 px-4 text-xs max-w-xs">
                              <p className="text-gray-800">{leave.reason}</p>
                              <div className="flex items-center gap-1.5 mt-1">
                                {isWhatsApp ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-green-50 text-green-700 border border-green-200">
                                    <MessageCircle className="w-3 h-3 text-green-600" />
                                    <span>WhatsApp Bot</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-gray-100 text-gray-600">
                                    <span>Web Form</span>
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${leave.status === 'approved'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : leave.status === 'rejected'
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                                  }`}
                              >
                                {leave.status}
                              </span>
                            </td>

                            <td className="py-3.5 px-4 text-xs text-gray-500 italic max-w-xs">
                              {leave.review_remarks && leave.review_remarks !== 'NA' ? leave.review_remarks : '--'}
                            </td>

                            <td className="py-3.5 px-4 text-right">
                              {isPending ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    onClick={() => handleReviewLeave(leave, 'approved')}
                                    className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition border border-emerald-200"
                                    title="Approve Leave"
                                  >
                                    <ThumbsUp className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => handleReviewLeave(leave, 'rejected')}
                                    className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition border border-red-200"
                                    title="Reject Leave"
                                  >
                                    <ThumbsDown className="w-4 h-4" />
                                  </button>
                                </div>
                              ) : (
                                <span className="text-xs text-gray-400 font-medium">Reviewed</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination footer for Leaves */}
              {filteredLeaves.length > 0 && (
                <div className="p-3.5 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-gray-50/60">
                  <div className="text-xs text-gray-500 font-medium">
                    Showing <span className="font-semibold text-gray-800">{(leavePage - 1) * leaveLimit + 1}</span> to{' '}
                    <span className="font-semibold text-gray-800">
                      {Math.min(leavePage * leaveLimit, filteredLeaves.length)}
                    </span>{' '}
                    of <span className="font-semibold text-gray-800">{filteredLeaves.length}</span> requests
                  </div>

                  {leaveTotalPages > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setLeavePage((p) => Math.max(1, p - 1))}
                        disabled={leavePage <= 1}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>
                      <span className="text-xs font-bold text-gray-700 px-2">
                        {leavePage} / {leaveTotalPages}
                      </span>
                      <button
                        onClick={() => setLeavePage((p) => Math.min(leaveTotalPages, p + 1))}
                        disabled={leavePage >= leaveTotalPages}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: OFFICIAL DUTY (OD) ================= */}
      {activeTab === 'duty' && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-gray-200/80 p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-xs font-bold text-gray-500 uppercase tracking-wider mr-1">Status:</span>
              <div className="flex items-center bg-gray-100 p-1 rounded-lg text-xs font-medium text-gray-600">
                <button
                  onClick={() => {
                    setDutyFilter('all');
                    setDutyPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-md transition ${dutyFilter === 'all' ? 'bg-white text-indigo-700 shadow-xs font-semibold' : 'hover:text-gray-900'
                    }`}
                >
                  All ({officialDutyRequests.length})
                </button>
                <button
                  onClick={() => {
                    setDutyFilter('pending');
                    setDutyPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-md transition ${dutyFilter === 'pending'
                    ? 'bg-white text-amber-700 shadow-xs font-semibold'
                    : 'hover:text-gray-900'
                    }`}
                >
                  Pending ({officialDutyRequests.filter((l) => l.status === 'pending').length})
                </button>
                <button
                  onClick={() => {
                    setDutyFilter('approved');
                    setDutyPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-md transition ${dutyFilter === 'approved'
                    ? 'bg-white text-emerald-700 shadow-xs font-semibold'
                    : 'hover:text-gray-900'
                    }`}
                >
                  Approved ({officialDutyRequests.filter((l) => l.status === 'approved').length})
                </button>
                <button
                  onClick={() => {
                    setDutyFilter('rejected');
                    setDutyPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-md transition ${dutyFilter === 'rejected' ? 'bg-white text-red-700 shadow-xs font-semibold' : 'hover:text-gray-900'
                    }`}
                >
                  Rejected ({officialDutyRequests.filter((l) => l.status === 'rejected').length})
                </button>
              </div>

              {/* Quick Jump to Leave Requests */}
              <button
                onClick={() => setActiveTab('leaves')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg transition"
                title="Switch to Staff Leave requests"
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>Leave Requests ({pureLeaveRequests.length})</span>
              </button>
            </div>

            <div className="flex items-center gap-2.5 w-full sm:w-auto">
              <div className="relative flex-1 sm:w-60">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={dutySearch}
                  onChange={(e) => {
                    setDutySearch(e.target.value);
                    setDutyPage(1);
                  }}
                  placeholder="Search staff, shift, reason..."
                  className="w-full pl-9 pr-7 py-1.5 text-xs bg-gray-50 focus:bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
                {dutySearch && (
                  <button
                    onClick={() => {
                      setDutySearch('');
                      setDutyPage(1);
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <span className="text-xs text-gray-400 font-medium hidden md:inline">
                Official duty via WhatsApp
              </span>
            </div>
          </div>

          {leaveLoading ? (
            <div className="bg-white rounded-2xl p-8 text-center border border-gray-200">
              <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin mx-auto mb-2" />
              <p className="text-sm text-gray-500">Loading official duty applications...</p>
            </div>
          ) : officialDutyRequests.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center max-w-md mx-auto shadow-xs">
              <Building2 className="w-12 h-12 text-gray-400 mx-auto mb-3" />
              <h3 className="text-base font-bold text-gray-900">No Official Duty Requests</h3>
              <p className="text-xs text-gray-500 mt-1">
                No official duty or shift duty applications found. When staff apply for official duty via WhatsApp, they will appear here.
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                      <th className="py-3.5 px-4">Staff Member</th>
                      <th className="py-3.5 px-4">Shift / Duty</th>
                      <th className="py-3.5 px-4">Date & Duration</th>
                      <th className="py-3.5 px-4">Reason & Source</th>
                      <th className="py-3.5 px-4">Status</th>
                      <th className="py-3.5 px-4">Review Notes</th>
                      <th className="py-3.5 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredDuty.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-gray-400 text-xs">
                          No official duty requests match your search or filter criteria.
                        </td>
                      </tr>
                    ) : (
                      paginatedDuty.map((duty) => {
                        const start = dayjs(duty.start_date);
                        const end = dayjs(duty.end_date);
                        const isPending = duty.status === 'pending';
                        const isWhatsApp = !!duty.whatsapp_message_id;

                        return (
                          <tr key={duty._id} className="hover:bg-slate-50/80 transition-colors">
                            <td className="py-3.5 px-4">
                              <p className="font-bold text-gray-900">{duty.staff_name || 'Staff'}</p>
                              <p className="text-xs text-gray-400 font-mono">ID: {duty.staff_id}</p>
                            </td>

                            <td className="py-3.5 px-4">
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <Building2 className="w-3.5 h-3.5 text-indigo-600" />
                                <span>{duty.shift_name || 'Official Duty'}</span>
                              </span>
                              {duty.shift_id && (
                                <p className="text-[11px] text-gray-400 font-mono mt-0.5 truncate max-w-[130px]">
                                  Shift ID: {duty.shift_id}
                                </p>
                              )}
                            </td>

                            <td className="py-3.5 px-4 text-xs font-medium text-gray-800">
                              <div>
                                <span className="font-bold">{start.format('DD MMM YYYY')}</span>
                                {duty.end_date && duty.end_date !== duty.start_date && (
                                  <span className="text-gray-500"> to {end.format('DD MMM YYYY')}</span>
                                )}
                              </div>
                              <span className="text-[11px] text-gray-400">
                                Applied: {dayjs(duty.created_at).format('hh:mm A')}
                              </span>
                            </td>

                            <td className="py-3.5 px-4 text-xs max-w-xs">
                              <p className="text-gray-800 font-medium">{duty.reason}</p>
                              <div className="flex items-center gap-1.5 mt-1">
                                {isWhatsApp ? (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-green-50 text-green-700 border border-green-200">
                                    <MessageCircle className="w-3 h-3 text-green-600" />
                                    <span>WhatsApp Bot</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-gray-100 text-gray-600">
                                    <span>Web Form</span>
                                  </span>
                                )}
                              </div>
                            </td>

                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border capitalize ${duty.status === 'approved'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : duty.status === 'rejected'
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : 'bg-amber-50 text-amber-700 border-amber-200'
                                  }`}
                              >
                                {duty.status}
                              </span>
                            </td>

                            <td className="py-3.5 px-4 text-xs text-gray-500 italic max-w-xs">
                              {duty.review_remarks && duty.review_remarks !== 'NA' ? duty.review_remarks : '--'}
                            </td>

                            <td className="py-3.5 px-4 text-right">
                              {isPending ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    onClick={() => handleReviewLeave(duty, 'approved')}
                                    className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition border border-emerald-200"
                                    title="Approve Official Duty"
                                  >
                                    <ThumbsUp className="w-4 h-4" />
                                  </button>
                                  <button
                                    onClick={() => handleReviewLeave(duty, 'rejected')}
                                    className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition border border-red-200"
                                    title="Reject Official Duty"
                                  >
                                    <ThumbsDown className="w-4 h-4" />
                                  </button>
                                </div>
                              ) : (
                                <span className="text-xs text-gray-400 font-medium">Reviewed</span>
                              )}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination footer for Official Duty */}
              {filteredDuty.length > 0 && (
                <div className="p-3.5 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-gray-50/60">
                  <div className="text-xs text-gray-500 font-medium">
                    Showing <span className="font-semibold text-gray-800">{(dutyPage - 1) * dutyLimit + 1}</span> to{' '}
                    <span className="font-semibold text-gray-800">
                      {Math.min(dutyPage * dutyLimit, filteredDuty.length)}
                    </span>{' '}
                    of <span className="font-semibold text-gray-800">{filteredDuty.length}</span> requests
                  </div>

                  {dutyTotalPages > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => setDutyPage((p) => Math.max(1, p - 1))}
                        disabled={dutyPage <= 1}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>
                      <span className="text-xs font-bold text-gray-700 px-2">
                        {dutyPage} / {dutyTotalPages}
                      </span>
                      <button
                        onClick={() => setDutyPage((p) => Math.min(dutyTotalPages, p + 1))}
                        disabled={dutyPage >= dutyTotalPages}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white border border-gray-200 rounded-lg hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================= TAB 3: MONTHLY SUMMARY & HOURS ================= */}
      {activeTab === 'summary' && (
        <div className="space-y-6">
          {/* Month Picker Card */}
          <div className="bg-white rounded-xl border border-gray-200/80 p-4 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-emerald-600" />
              <div>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">Select Month:</p>
                <input
                  type="month"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="mt-0.5 px-3 py-1.5 text-sm font-bold bg-gray-50 focus:bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setSelectedMonth(dayjs().format('YYYY-MM'))}
                className="px-3 py-1.5 text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition"
              >
                This Month
              </button>
              <button
                onClick={() => setSelectedMonth(dayjs().subtract(1, 'month').format('YYYY-MM'))}
                className="px-3 py-1.5 text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition"
              >
                Previous Month
              </button>
            </div>
          </div>

          {/* Monthly Table */}
          {summaryLoading ? (
            <div className="bg-white rounded-2xl p-12 text-center border border-gray-200">
              <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin mx-auto mb-2" />
              <p className="text-sm text-gray-500">Calculating monthly hours for all staff...</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                      <th className="py-3.5 px-4">Staff Member</th>
                      <th className="py-3.5 px-4">Total Days Recorded</th>
                      <th className="py-3.5 px-4 text-emerald-600">Present Days</th>
                      <th className="py-3.5 px-4 text-amber-600">Incomplete Check-Outs</th>
                      <th className="py-3.5 px-4 text-teal-700">Total Work Hours</th>
                      <th className="py-3.5 px-4 text-indigo-700">Avg Hours / Day</th>
                      <th className="py-3.5 px-4">Attendance Rate</th>
                      <th className="py-3.5 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {staffList.map((staff) => {
                      const sId = getStaffId(staff);
                      const summary = monthlySummaries[sId] || {
                        total_days: 0,
                        present: 0,
                        incomplete_checkouts: 0,
                        total_hours: 0,
                      };

                      const total = summary.total_days || 0;
                      const incomplete = summary.incomplete_checkouts || 0;
                      const totalHours = summary.total_hours || 0;
                      const avgHours = total > 0 ? totalHours / total : 0;
                      const rate = total > 0 ? Math.round(((summary.present || 0) / total) * 100) : 0;

                      return (
                        <tr key={sId} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3.5 px-4">
                            <p className="font-bold text-gray-900">{staff.name || 'Unnamed'}</p>
                            <p className="text-xs text-gray-400 font-mono">ID: {sId}</p>
                          </td>
                          <td className="py-3.5 px-4 font-bold text-gray-700">{total}</td>
                          <td className="py-3.5 px-4 font-extrabold text-emerald-600">{summary.present || 0}</td>
                          <td className="py-3.5 px-4">
                            {incomplete > 0 ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200">
                                <span>{incomplete}</span>
                                <span className="text-[10px] font-normal">missing check-out</span>
                              </span>
                            ) : (
                              <span className="text-xs text-gray-400">0</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-bold text-teal-700 text-sm whitespace-nowrap">
                            {formatDecimalHours(totalHours)}
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-indigo-700 text-sm whitespace-nowrap">
                            {formatDecimalHours(avgHours)}
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <div className="w-16 bg-gray-100 rounded-full h-2 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${rate >= 80 ? 'bg-emerald-500' : rate >= 60 ? 'bg-amber-500' : 'bg-red-500'
                                    }`}
                                  style={{ width: `${rate}%` }}
                                />
                              </div>
                              <span className="text-xs font-bold text-gray-700">{rate}%</span>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <button
                              onClick={() => handleOpenStaffHistory(staff)}
                              className="px-3 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition"
                            >
                              Details
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================= MODAL 1: APPLY LEAVE MODAL ================= */}
      {isApplyLeaveOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs transition-opacity duration-200"
          onClick={() => setIsApplyLeaveOpen(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 sm:p-7 border border-gray-200 transform transition-all"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  <Briefcase className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Apply for Staff Leave</h3>
                  <p className="text-xs text-gray-500">Record scheduled leave for approval</p>
                </div>
              </div>
              <button
                onClick={() => setIsApplyLeaveOpen(false)}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleApplyLeaveSubmit} className="mt-5 space-y-4">
              {/* Select Staff */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Staff Member <span className="text-red-500">*</span>
                </label>
                <select
                  value={leaveFormData.staff_id}
                  onChange={(e) => setLeaveFormData({ ...leaveFormData, staff_id: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm bg-gray-50 focus:bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                >
                  <option value="">-- Choose Employee --</option>
                  {staffList.map((s) => (
                    <option key={getStaffId(s)} value={getStaffId(s)}>
                      {s.name} ({s.role || 'Staff'}) - ID: {getStaffId(s)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Date Range */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Start Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={leaveFormData.start_date}
                    onChange={(e) => setLeaveFormData({ ...leaveFormData, start_date: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm font-semibold bg-gray-50 focus:bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    End Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={leaveFormData.end_date}
                    onChange={(e) => setLeaveFormData({ ...leaveFormData, end_date: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm font-semibold bg-gray-50 focus:bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    required
                  />
                </div>
              </div>

              {/* Reason */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Reason for Leave <span className="text-red-500">*</span>
                </label>
                <textarea
                  rows={3}
                  value={leaveFormData.reason}
                  onChange={(e) => setLeaveFormData({ ...leaveFormData, reason: e.target.value })}
                  placeholder="e.g., Medical leave, family function, personal emergency"
                  className="w-full px-3.5 py-2 text-sm bg-gray-50 focus:bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 resize-none"
                  required
                />
              </div>

              {/* Form Actions */}
              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsApplyLeaveOpen(false)}
                  className="px-4 py-2 text-sm font-semibold text-gray-600 hover:bg-gray-100 rounded-xl transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl shadow-md shadow-emerald-600/25 transition active:scale-95"
                >
                  Submit Application
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= MODAL 2: STAFF HISTORY MODAL ================= */}
      {selectedStaffForHistory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs transition-opacity duration-200"
          onClick={() => setSelectedStaffForHistory(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-3xl w-full p-6 sm:p-7 border border-gray-200 transform transition-all max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold text-base border border-emerald-100">
                  {getInitials(selectedStaffForHistory.name)}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">{selectedStaffForHistory.name}</h3>
                  <p className="text-xs text-gray-500">
                    ID: {getStaffId(selectedStaffForHistory)} | {selectedStaffForHistory.role || 'Staff'} (
                    {selectedStaffForHistory.speciality || 'General'})
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedStaffForHistory(null)}
                className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Filter Date Range & Add Missing Date */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 my-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-bold text-gray-600 uppercase">History Date Range:</span>
                <input
                  type="date"
                  value={historyDateRange.startDate}
                  onChange={(e) => setHistoryDateRange({ ...historyDateRange, startDate: e.target.value })}
                  className="px-2.5 py-1 text-xs font-semibold bg-white border border-gray-200 rounded-lg"
                />
                <span className="text-xs text-gray-400">to</span>
                <input
                  type="date"
                  value={historyDateRange.endDate}
                  onChange={(e) => setHistoryDateRange({ ...historyDateRange, endDate: e.target.value })}
                  className="px-2.5 py-1 text-xs font-semibold bg-white border border-gray-200 rounded-lg"
                />
                <button
                  onClick={() => handleOpenStaffHistory(selectedStaffForHistory)}
                  className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg transition"
                >
                  Apply
                </button>
              </div>

              <button
                onClick={() => openMarkAttendanceModal(selectedStaffForHistory, dayjs().subtract(1, 'day').format('YYYY-MM-DD'))}
                className="inline-flex items-center gap-1 px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold rounded-lg transition shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Mark Missing Date</span>
              </button>
            </div>

            {/* History Table */}
            {historyLoading ? (
              <div className="py-12 text-center">
                <RefreshCw className="w-6 h-6 text-emerald-600 animate-spin mx-auto mb-2" />
                <p className="text-xs text-gray-500">Fetching attendance logs...</p>
              </div>
            ) : staffHistoryRecords.length === 0 ? (
              <div className="py-12 text-center text-gray-400 text-xs">
                No attendance logs found in this date range.
              </div>
            ) : (
              <div className="border border-gray-200 rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-gray-500 font-bold uppercase tracking-wider">
                      <th className="py-2.5 px-3">Date</th>
                      <th className="py-2.5 px-3">Shift</th>
                      <th className="py-2.5 px-3">Check-In</th>
                      <th className="py-2.5 px-3">Check-Out</th>
                      <th className="py-2.5 px-3">Duration</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Remarks</th>
                      <th className="py-2.5 px-3 text-right">Edit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {staffHistoryRecords.map((rec) => {
                      const duration = computeWorkingHours(rec.check_in, rec.check_out);
                      const isComplete = !!rec.check_out;
                      const inDate = getRecordCheckInDate(rec);
                      const outDate = getRecordCheckOutDate(rec);
                      const isOvernight = isOvernightRecord(rec);
                      const hasDiffOutDate = inDate && outDate && outDate !== inDate;

                      return (
                        <tr key={rec._id || rec.date} className={`hover:bg-slate-50 ${isOvernight ? 'bg-indigo-50/20' : ''}`}>
                          <td className="py-2.5 px-3 font-bold text-gray-800 whitespace-nowrap">
                            {dayjs(rec.date || inDate).format('DD MMM YYYY (ddd)')}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-gray-100 text-gray-700">
                              {rec.shift_name || 'Standard'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-gray-800 whitespace-nowrap">
                            {formatTime(rec.check_in)}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-gray-800 whitespace-nowrap">
                            {rec.check_out ? (
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span>{formatTime(rec.check_out)}</span>
                                {hasDiffOutDate && (
                                  <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-700">
                                    +1d ({formatShortDate(outDate)})
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <span className={`italic ${isOvernight ? 'text-indigo-600' : 'text-amber-600'}`}>
                                  {isOvernight ? 'On overnight' : 'On duty'}
                                </span>
                                {rec._id && (
                                  <button
                                    onClick={() => openCheckOutModal(selectedStaffForHistory, rec)}
                                    disabled={actionLoadingId === getStaffId(selectedStaffForHistory)}
                                    className="px-2 py-0.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded text-[10px] font-bold transition disabled:opacity-50"
                                  >
                                    Check Out
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 font-bold text-emerald-700 whitespace-nowrap">
                            {duration.text}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${isComplete
                                  ? 'bg-teal-50 text-teal-700 border-teal-200'
                                  : isOvernight
                                    ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                    : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  }`}
                              >
                                <span
                                  className={`w-1.5 h-1.5 rounded-full ${isComplete
                                    ? 'bg-teal-500'
                                    : isOvernight
                                      ? 'bg-indigo-500 animate-pulse'
                                      : 'bg-emerald-500 animate-pulse'
                                    }`}
                                />
                                <span>{isComplete ? 'Completed' : 'On Duty'}</span>
                              </span>
                              {isOvernight && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-100 text-indigo-700">
                                  <Moon className="w-2.5 h-2.5" /> Overnight
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-gray-500 italic max-w-xs truncate">
                            {rec.remarks || '--'}
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {rec._id && (
                              <button
                                onClick={() => openEditAttendanceModal(selectedStaffForHistory, rec)}
                                title="Edit Check-In / Check-Out Date & Time"
                                className="p-1.5 text-gray-400 hover:text-teal-700 hover:bg-teal-50 rounded-lg transition"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= MODAL 3: ADMIN DATE-TIME ATTENDANCE MODAL ================= */}
      <MarkAttendanceModal
        isOpen={attendanceModal.isOpen}
        mode={attendanceModal.mode}
        staff={attendanceModal.staff}
        record={attendanceModal.record}
        defaultDate={attendanceModal.defaultDate || selectedDate}
        shifts={shifts}
        existingRecords={attendanceModal.existingRecords || []}
        submitting={modalSubmitting}
        onClose={closeAttendanceModal}
        onSubmit={handleAttendanceModalSubmit}
      />
    </div>
  );
}
