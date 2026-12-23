import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Clock,
  Calendar,
  LogIn,
  LogOut,
  Edit3,
  Moon,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  FileText,
  Briefcase
} from 'lucide-react';
import dayjs from 'dayjs';

/**
 * Build IST ISO-8601 datetime string expected by backend parse_ist_datetime()
 * e.g. ("2026-11-17", "20:00") => "2026-11-17T20:00:00+05:30"
 */
export const toIstIsoString = (dateStr, timeStr) => {
  if (!dateStr || !timeStr) return null;
  const cleanTime = timeStr.length === 5 ? `${timeStr}:00` : timeStr;
  return `${dateStr}T${cleanTime}+05:30`;
};

/**
 * Parse HH:mm from a shift time string (e.g. "09:00" or "21:30")
 */
const normalizeTimeHHmm = (timeStr, fallback = '09:00') => {
  if (!timeStr) return fallback;
  const match = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})/);
  if (!match) return fallback;
  return `${match[1].padStart(2, '0')}:${match[2]}`;
};

/**
 * Compute default check-out date & time from check-in date + shift start/end
 */
const computeShiftCheckOut = (checkInDate, shift) => {
  if (!shift || !shift.end_time) {
    return {
      date: checkInDate,
      time: dayjs().format('HH:mm'),
    };
  }
  const startHHmm = normalizeTimeHHmm(shift.start_time, '09:00');
  const endHHmm = normalizeTimeHHmm(shift.end_time, '18:00');
  const isOvernightShift = endHHmm <= startHHmm;
  const outDate = isOvernightShift
    ? dayjs(checkInDate).add(1, 'day').format('YYYY-MM-DD')
    : checkInDate;

  return {
    date: outDate,
    time: endHHmm,
    isOvernightShift,
  };
};

export default function MarkAttendanceModal({
  isOpen,
  mode = 'mark', // 'mark' | 'checkout' | 'edit'
  staff,
  record,
  defaultDate,
  shifts = [],
  existingRecords = [], // Existing attendance records for this staff today (supports multi-shift)
  submitting = false,
  onClose,
  onSubmit,
}) {
  const [shiftId, setShiftId] = useState('');
  const [checkInDate, setCheckInDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [checkInTime, setCheckInTime] = useState(dayjs().format('HH:mm'));
  const [includeCheckOut, setIncludeCheckOut] = useState(false);
  const [checkOutDate, setCheckOutDate] = useState(dayjs().format('YYYY-MM-DD'));
  const [checkOutTime, setCheckOutTime] = useState(dayjs().format('HH:mm'));
  const [remarks, setRemarks] = useState('');
  const [validationError, setValidationError] = useState('');

  // Set of shift IDs already attended today by this staff member
  const attendedShiftIds = useMemo(() => {
    if (!existingRecords || !Array.isArray(existingRecords)) return new Set();
    return new Set(existingRecords.map((r) => r.shift_id).filter(Boolean));
  }, [existingRecords]);

  // Populate initial form values whenever modal opens
  useEffect(() => {
    if (!isOpen || !staff) return;

    const today = dayjs().format('YYYY-MM-DD');
    const nowTime = dayjs().format('HH:mm');
    const targetDate = defaultDate || today;
    const isPastDate = targetDate < today;

    // In mark mode, if default shift is already attended today, pick the first available un-attended shift
    let initialShiftId = record?.shift_id || staff?.shift_id || '';
    if (mode === 'mark' && attendedShiftIds.has(initialShiftId)) {
      const firstAvailable = shifts.find((s) => !attendedShiftIds.has(s._id));
      initialShiftId = firstAvailable ? firstAvailable._id : '';
    } else if (mode === 'mark' && !initialShiftId && shifts.length > 0) {
      const firstAvailable = shifts.find((s) => !attendedShiftIds.has(s._id));
      initialShiftId = firstAvailable ? firstAvailable._id : shifts[0]._id;
    }

    const matchedShift = shifts.find((s) => s._id === initialShiftId);

    setShiftId(initialShiftId);
    setValidationError('');

    if (mode === 'checkout' && record) {
      const parsedIn = record.check_in ? dayjs(record.check_in) : dayjs(targetDate);
      const inD = parsedIn.isValid() ? parsedIn.format('YYYY-MM-DD') : targetDate;
      const inT = parsedIn.isValid() ? parsedIn.format('HH:mm') : '09:00';
      setCheckInDate(inD);
      setCheckInTime(inT);
      setIncludeCheckOut(true);

      // Default checkout date: today if record started today or yesterday; otherwise shift end date
      if (inD === today || inD === dayjs(today).subtract(1, 'day').format('YYYY-MM-DD')) {
        setCheckOutDate(today);
        setCheckOutTime(nowTime);
      } else {
        const shiftEnd = computeShiftCheckOut(inD, matchedShift);
        setCheckOutDate(shiftEnd.date);
        setCheckOutTime(matchedShift?.end_time ? shiftEnd.time : '18:00');
      }
      setRemarks(record.remarks || '');
    } else if (mode === 'edit' && record) {
      const parsedIn = record.check_in ? dayjs(record.check_in) : dayjs(record.date || targetDate);
      const inD = parsedIn.isValid() ? parsedIn.format('YYYY-MM-DD') : targetDate;
      const inT = parsedIn.isValid() ? parsedIn.format('HH:mm') : '09:00';
      setCheckInDate(inD);
      setCheckInTime(inT);

      if (record.check_out) {
        const parsedOut = dayjs(record.check_out);
        setIncludeCheckOut(true);
        setCheckOutDate(parsedOut.isValid() ? parsedOut.format('YYYY-MM-DD') : inD);
        setCheckOutTime(parsedOut.isValid() ? parsedOut.format('HH:mm') : '18:00');
      } else {
        setIncludeCheckOut(false);
        const shiftEnd = computeShiftCheckOut(inD, matchedShift);
        setCheckOutDate(inD < today ? shiftEnd.date : today);
        setCheckOutTime(matchedShift?.end_time ? shiftEnd.time : nowTime);
      }
      setRemarks(record.remarks || '');
    } else {
      // mode === 'mark' (New Check-In or Full Retroactive Attendance)
      setCheckInDate(targetDate);
      if (targetDate === today) {
        setCheckInTime(nowTime);
      } else if (matchedShift?.start_time) {
        setCheckInTime(normalizeTimeHHmm(matchedShift.start_time, '09:00'));
      } else {
        setCheckInTime('09:00');
      }

      // Auto-enable Check-Out input for past dates (admin usually marks full unmarked attendance)
      setIncludeCheckOut(isPastDate);
      if (matchedShift?.end_time) {
        const shiftEnd = computeShiftCheckOut(targetDate, matchedShift);
        setCheckOutDate(shiftEnd.date);
        setCheckOutTime(shiftEnd.time);
      } else {
        setCheckOutDate(targetDate);
        setCheckOutTime(targetDate === today ? nowTime : '18:00');
      }
      setRemarks('');
    }
  }, [isOpen, mode, staff, record, defaultDate, shifts]);

  const selectedShift = useMemo(
    () => shifts.find((s) => s._id === shiftId) || null,
    [shifts, shiftId]
  );

  // Live duration & overnight calculation
  const preview = useMemo(() => {
    const inIso = toIstIsoString(checkInDate, checkInTime);
    const showOut = mode === 'checkout' || includeCheckOut;
    const outIso = showOut ? toIstIsoString(checkOutDate, checkOutTime) : null;

    if (!inIso || !outIso) {
      return {
        hasOut: false,
        isValid: true,
        isOvernight: false,
        dayDiff: 0,
        durationText: '--',
        hours: 0,
        exceeds24h: false,
      };
    }

    const start = dayjs(inIso);
    const end = dayjs(outIso);
    if (!start.isValid() || !end.isValid()) {
      return {
        hasOut: true,
        isValid: false,
        error: 'Please enter valid check-in and check-out date & time.',
        isOvernight: false,
        dayDiff: 0,
        durationText: '--',
        hours: 0,
        exceeds24h: false,
      };
    }

    const diffMins = end.diff(start, 'minute');
    if (diffMins <= 0) {
      return {
        hasOut: true,
        isValid: false,
        error: 'Check-out date & time must be after check-in date & time.',
        isOvernight: false,
        dayDiff: 0,
        durationText: 'Invalid',
        hours: 0,
        exceeds24h: false,
      };
    }

    const hrs = Math.floor(diffMins / 60);
    const mins = diffMins % 60;
    const dayDiff = dayjs(checkOutDate).diff(dayjs(checkInDate), 'day');
    const durationText = `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;
    const isExact24h = diffMins === 24 * 60;
    const exceeds24h = diffMins > 24 * 60;

    return {
      hasOut: true,
      isValid: true,
      isOvernight: checkOutDate > checkInDate,
      isExact24h,
      dayDiff,
      durationText,
      hours: parseFloat((diffMins / 60).toFixed(2)),
      exceeds24h,
    };
  }, [checkInDate, checkInTime, checkOutDate, checkOutTime, includeCheckOut, mode]);

  if (!isOpen || !staff) return null;

  // Quick helper: Fill shift start & end times (auto-handles overnight shifts!)
  const handleFillShiftTimings = () => {
    if (!selectedShift) return;
    if (mode !== 'checkout' && selectedShift.start_time) {
      setCheckInTime(normalizeTimeHHmm(selectedShift.start_time, '09:00'));
    }
    if (selectedShift.end_time) {
      const shiftEnd = computeShiftCheckOut(checkInDate, selectedShift);
      setIncludeCheckOut(true);
      setCheckOutDate(shiftEnd.date);
      setCheckOutTime(shiftEnd.time);
    }
    setValidationError('');
  };

  // Quick helper: Set Check-In to Now
  const handleSetCheckInNow = () => {
    setCheckInDate(dayjs().format('YYYY-MM-DD'));
    setCheckInTime(dayjs().format('HH:mm'));
    setValidationError('');
  };

  // Quick helper: Set Check-Out to Now
  const handleSetCheckOutNow = () => {
    setCheckOutDate(dayjs().format('YYYY-MM-DD'));
    setCheckOutTime(dayjs().format('HH:mm'));
    setValidationError('');
  };

  // Quick helper: Set Check-Out Date to Next Morning (+1 Day from Check-In Date)
  const handleSetNextDayCheckOut = () => {
    const nextDay = dayjs(checkInDate).add(1, 'day').format('YYYY-MM-DD');
    setCheckOutDate(nextDay);
    if (!checkOutTime || checkOutTime >= '12:00') {
      setCheckOutTime(selectedShift?.end_time ? normalizeTimeHHmm(selectedShift.end_time, '08:00') : '08:00');
    }
    setValidationError('');
  };

  // Quick helper: Set 24-Hour Shift across midnight (same time next day)
  const handleSet24hShift = () => {
    const nextDay = dayjs(checkInDate).add(1, 'day').format('YYYY-MM-DD');
    setIncludeCheckOut(true);
    setCheckOutDate(nextDay);
    setCheckOutTime(checkInTime);
    setValidationError('');
  };

  const handleFormSubmit = (e) => {
    e.preventDefault();
    setValidationError('');

    if (mode !== 'checkout') {
      if (!checkInDate || !checkInTime) {
        setValidationError('Check-in date and time are required.');
        return;
      }
      const effectiveShiftId = shiftId || staff?.shift_id;
      if (!effectiveShiftId) {
        setValidationError('Please select a shift. Shift is mandatory for attendance check-in.');
        return;
      }
      if (mode === 'mark' && attendedShiftIds.has(effectiveShiftId)) {
        setValidationError('Attendance has already been recorded for this shift today. Please choose a different shift.');
        return;
      }
    }

    const showOut = mode === 'checkout' || includeCheckOut;
    if (showOut && (!checkOutDate || !checkOutTime)) {
      setValidationError('Check-out date and time are required.');
      return;
    }

    if (showOut && !preview.isValid) {
      setValidationError(preview.error || 'Check-out must be after check-in.');
      return;
    }

    const checkInIso = toIstIsoString(checkInDate, checkInTime);
    const checkOutIso = showOut ? toIstIsoString(checkOutDate, checkOutTime) : null;

    const payload = {};
    if (mode === 'checkout') {
      payload.check_out = checkOutIso;
      if (remarks.trim()) payload.remarks = remarks.trim();
    } else if (mode === 'edit') {
      payload.check_in = checkInIso;
      if (checkOutIso) payload.check_out = checkOutIso;
      if (shiftId) payload.shift_id = shiftId;
      if (remarks.trim()) payload.remarks = remarks.trim();
    } else {
      // mode === 'mark'
      payload.check_in = checkInIso;
      if (checkOutIso) payload.check_out = checkOutIso;
      payload.shift_id = shiftId || staff?.shift_id;
      if (remarks.trim()) payload.remarks = remarks.trim();
    }

    onSubmit({ mode, staff, record, payload });
  };

  const modalTitle =
    mode === 'checkout'
      ? 'Mark Staff Check-Out'
      : mode === 'edit'
      ? 'Edit Attendance Record'
      : 'Mark Staff Attendance';

  const modalSubtitle =
    mode === 'checkout'
      ? 'Select exact check-out date & time (supports next-morning overnight check-out)'
      : mode === 'edit'
      ? 'Adjust check-in / check-out date, time, shift or remarks'
      : 'Select check-in date & time and optionally add check-out for unmarked or overnight shifts';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-3 sm:p-4 animate-in fade-in zoom-in duration-150"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-xl max-h-[92vh] overflow-hidden flex flex-col border border-slate-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 border-b border-slate-100 bg-slate-50/80 flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-white shadow-sm ${
                mode === 'checkout'
                  ? 'bg-indigo-600'
                  : mode === 'edit'
                  ? 'bg-teal-600'
                  : 'bg-emerald-600'
              }`}
            >
              {mode === 'checkout' ? (
                <LogOut className="w-5 h-5" />
              ) : mode === 'edit' ? (
                <Edit3 className="w-5 h-5" />
              ) : (
                <LogIn className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-tight">{modalTitle}</h3>
              <p className="text-xs text-slate-500 mt-0.5">{modalSubtitle}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-lg transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Staff Banner */}
        <div className="px-5 py-3 bg-emerald-50/60 border-b border-emerald-100 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-sm font-bold text-slate-900 truncate">{staff.name || record?.staff_name || 'Staff'}</p>
            <p className="text-xs text-slate-500 truncate">
              {staff.designation || staff.role || 'Staff'}
              {staff.staffId || staff.EmpID ? ` • #${staff.staffId || staff.EmpID}` : ''}
            </p>
          </div>
          {mode === 'checkout' && record?.check_in && (
            <div className="text-right shrink-0">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Checked In</span>
              <span className="text-xs font-bold text-indigo-700">
                {dayjs(record.check_in).format('DD MMM YYYY, hh:mm A')}
              </span>
            </div>
          )}
        </div>

        {/* Form Body */}
        <form onSubmit={handleFormSubmit} className="overflow-y-auto p-5 space-y-5 flex-1">
          {validationError && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-medium flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{validationError}</span>
            </div>
          )}

          {/* Shift Selector (for Mark & Edit modes) */}
          {mode !== 'checkout' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Briefcase className="w-3.5 h-3.5 text-teal-600" />
                  <span>
                    Shift <span className="text-red-500">*</span>
                  </span>
                </label>
                {selectedShift && (
                  <button
                    type="button"
                    onClick={handleFillShiftTimings}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-700 hover:text-teal-800 bg-teal-50 hover:bg-teal-100 px-2.5 py-1 rounded-lg border border-teal-200 transition"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Fill Shift Timings</span>
                  </button>
                )}
              </div>
              <select
                value={shiftId}
                onChange={(e) => {
                  setShiftId(e.target.value);
                  setValidationError('');
                }}
                required
                className="w-full px-3 py-2.5 text-sm bg-slate-50 focus:bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 transition"
              >
                <option value="">-- Select Shift * --</option>
                {shifts.map((s) => {
                  const isAttended = mode === 'mark' && attendedShiftIds.has(s._id);
                  return (
                    <option key={s._id} value={s._id} disabled={isAttended}>
                      {s.shift_name} ({s.start_time || '--:--'} - {s.end_time || '--:--'})
                      {isAttended ? ' — (Already Attended Today)' : ''}
                    </option>
                  );
                })}
              </select>
              {shifts.length === 0 && (
                <p className="text-[11px] text-amber-600">
                  No shifts found. Configure shifts under Shift Management.
                </p>
              )}
            </div>
          )}

          {/* Check-In Date & Time (editable in Mark & Edit modes) */}
          {mode !== 'checkout' && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                  <LogIn className="w-3.5 h-3.5 text-emerald-600" />
                  Check-In Date & Time <span className="text-red-500">*</span>
                </span>
                <button
                  type="button"
                  onClick={handleSetCheckInNow}
                  className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 bg-white hover:bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg transition"
                >
                  Set Now
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Check-In Date</label>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={checkInDate}
                      onChange={(e) => {
                        const newDate = e.target.value;
                        setCheckInDate(newDate);
                        // Keep checkOutDate >= newDate when not intentionally overnight
                        if (checkOutDate < newDate) {
                          setCheckOutDate(newDate);
                        }
                      }}
                      required
                      className="w-full pl-9 pr-3 py-2 text-sm font-semibold bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Check-In Time</label>
                  <div className="relative">
                    <Clock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="time"
                      value={checkInTime}
                      onChange={(e) => setCheckInTime(e.target.value)}
                      required
                      className="w-full pl-9 pr-3 py-2 text-sm font-semibold bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Toggle for Including Check-Out (in Mark & Edit modes) */}
          {mode !== 'checkout' && (
            <label className="flex items-center justify-between p-3.5 bg-white border border-slate-200 rounded-xl cursor-pointer hover:border-teal-300 transition">
              <div>
                <p className="text-xs font-bold text-slate-800">
                  {mode === 'edit' ? 'Include / Update Check-Out Time' : 'Also Mark Check-Out Now'}
                </p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Enable to record both check-in and check-out (including next-morning overnight check-out)
                </p>
              </div>
              <input
                type="checkbox"
                checked={includeCheckOut}
                onChange={(e) => setIncludeCheckOut(e.target.checked)}
                className="w-4 h-4 rounded accent-teal-600 cursor-pointer shrink-0 ml-3"
              />
            </label>
          )}

          {/* Check-Out Date & Time Section */}
          {(mode === 'checkout' || includeCheckOut) && (
            <div className="p-4 rounded-2xl bg-indigo-50/50 border border-indigo-200/80 space-y-3">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="text-xs font-bold text-indigo-900 uppercase tracking-wider flex items-center gap-1.5">
                  <LogOut className="w-3.5 h-3.5 text-indigo-600" />
                  Check-Out Date & Time <span className="text-red-500">*</span>
                </span>
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={handleSet24hShift}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-700 hover:text-purple-800 bg-white hover:bg-purple-100 border border-purple-200 px-2.5 py-0.5 rounded-lg transition"
                    title="Set 24-hour shift across midnight (+1 day same time)"
                  >
                    <Clock className="w-3 h-3 text-purple-600" />
                    <span>24h Shift</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSetNextDayCheckOut}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 hover:text-indigo-800 bg-white hover:bg-indigo-100 border border-indigo-200 px-2.5 py-0.5 rounded-lg transition"
                    title="Set check-out to next morning (overnight shift)"
                  >
                    <Moon className="w-3 h-3" />
                    <span>+1 Day (Overnight)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSetCheckOutNow}
                    className="text-[11px] font-bold text-emerald-700 hover:text-emerald-800 bg-white hover:bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg transition"
                  >
                    Set Now
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Check-Out Date</label>
                  <div className="relative">
                    <Calendar className="w-3.5 h-3.5 text-indigo-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="date"
                      value={checkOutDate}
                      min={checkInDate}
                      onChange={(e) => setCheckOutDate(e.target.value)}
                      required
                      className="w-full pl-9 pr-3 py-2 text-sm font-semibold bg-white border border-indigo-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Check-Out Time</label>
                  <div className="relative">
                    <Clock className="w-3.5 h-3.5 text-indigo-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="time"
                      value={checkOutTime}
                      onChange={(e) => setCheckOutTime(e.target.value)}
                      required
                      className="w-full pl-9 pr-3 py-2 text-sm font-semibold bg-white border border-indigo-200 rounded-xl outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </div>

              {/* Live Duration & Overnight Preview */}
              <div
                className={`p-3 rounded-xl border text-xs flex items-center justify-between flex-wrap gap-2 ${
                  !preview.isValid
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : preview.exceeds24h
                    ? 'bg-amber-50 border-amber-200 text-amber-800'
                    : preview.isExact24h
                    ? 'bg-purple-50 border-purple-200 text-purple-900'
                    : preview.isOvernight
                    ? 'bg-indigo-100/70 border-indigo-300 text-indigo-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-800'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold">
                  {!preview.isValid ? (
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  ) : preview.exceeds24h ? (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  ) : preview.isExact24h ? (
                    <Clock className="w-4 h-4 text-purple-600 shrink-0" />
                  ) : preview.isOvernight ? (
                    <Moon className="w-4 h-4 text-indigo-700 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                  )}
                  <span>
                    {!preview.isValid
                      ? preview.error
                      : preview.exceeds24h
                      ? `Duration is ${preview.durationText} (> 24h) — please verify check-out date`
                      : preview.isExact24h
                      ? `Total Duration: ${preview.durationText} (Full 24-Hour Shift)`
                      : `Total Duration: ${preview.durationText}`}
                  </span>
                </div>

                {preview.isValid && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {preview.isExact24h ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-600 text-white">
                        24-Hour Shift (+1d)
                      </span>
                    ) : preview.isOvernight ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-600 text-white">
                        Overnight (+{preview.dayDiff} {preview.dayDiff === 1 ? 'day' : 'days'})
                      </span>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Remarks / Admin Note */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-slate-400" />
              <span>Remarks / Admin Note (Optional)</span>
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g., Forgot to check out, Night shift, Marked by admin"
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 focus:bg-white border border-slate-200 rounded-xl outline-none focus:ring-2 focus:ring-teal-500 transition placeholder:text-slate-400"
            />
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || ((mode === 'checkout' || includeCheckOut) && !preview.isValid)}
              className={`px-5 py-2.5 text-xs sm:text-sm font-bold text-white rounded-xl shadow-md transition active:scale-95 disabled:opacity-50 inline-flex items-center gap-2 ${
                mode === 'checkout'
                  ? 'bg-indigo-600 hover:bg-indigo-700 shadow-indigo-200'
                  : mode === 'edit'
                  ? 'bg-teal-600 hover:bg-teal-700 shadow-teal-200'
                  : 'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-200'
              }`}
            >
              {submitting ? (
                <RefreshCw className="w-4 h-4 animate-spin" />
              ) : mode === 'checkout' ? (
                <LogOut className="w-4 h-4" />
              ) : mode === 'edit' ? (
                <Edit3 className="w-4 h-4" />
              ) : (
                <CheckCircle2 className="w-4 h-4" />
              )}
              <span>
                {submitting
                  ? 'Saving...'
                  : mode === 'checkout'
                  ? 'Confirm Check-Out'
                  : mode === 'edit'
                  ? 'Save Changes'
                  : includeCheckOut
                  ? 'Save Attendance'
                  : 'Confirm Check-In'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
