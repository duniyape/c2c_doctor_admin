import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Clock,
  Plus,
  Edit3,
  Trash2,
  Search,
  Filter,
  CheckCircle2,
  XCircle,
  Sun,
  Sunset,
  Moon,
  RefreshCw,
  AlertCircle,
  Calendar,
  Sparkles,
  Grid,
  List,
  Check,
  X,
  Clock4,
  Layers
} from 'lucide-react';
import Swal from 'sweetalert2';
import {
  fetchDoctorShifts,
  createShift,
  updateShift,
  deleteShift,
  getDoctorId
} from '../../api/shiftApi';

// Preset configurations for fast creation
const SHIFT_PRESETS = [
  { name: 'Morning OPD', start: '09:00', end: '13:00', desc: 'Morning consultation & rounds' },
  { name: 'Afternoon Shift', start: '13:30', end: '17:30', desc: 'Afternoon OPD & follow-ups' },
  { name: 'Evening OPD', start: '18:00', end: '21:00', desc: 'Evening consultation & emergencies' },
  { name: 'Night Shift', start: '21:00', end: '06:00', desc: 'Overnight on-call duty' },
  { name: 'Full Day', start: '09:00', end: '18:00', desc: 'Full day standard consultation' },
];

/**
 * Convert 24-hr time string (e.g., "14:30") to 12-hr format (e.g., "2:30 PM")
 */
const formatTime12Hour = (timeStr) => {
  if (!timeStr) return '--:--';
  const parts = timeStr.split(':');
  if (parts.length < 2) return timeStr;

  let hours = parseInt(parts[0], 10);
  const minutes = parts[1].padStart(2, '0');
  if (isNaN(hours)) return timeStr;

  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  hours = hours ? hours : 12; // 0 hour should be 12
  return `${hours}:${minutes} ${ampm}`;
};

/**
 * Calculate total minutes and duration string between start and end time.
 * Correctly accounts for overnight shifts spanning past midnight.
 */
const getShiftDuration = (startStr, endStr) => {
  if (!startStr || !endStr) return { durationText: '--', minutes: 0, isOvernight: false };

  const [startH, startM] = startStr.split(':').map(Number);
  const [endH, endM] = endStr.split(':').map(Number);

  if (isNaN(startH) || isNaN(startM) || isNaN(endH) || isNaN(endM)) {
    return { durationText: '--', minutes: 0, isOvernight: false };
  }

  const startTotal = startH * 60 + startM;
  const endTotal = endH * 60 + endM;

  let diff = endTotal - startTotal;
  let isOvernight = false;

  if (diff <= 0) {
    // Spans past midnight
    diff += 24 * 60;
    isOvernight = true;
  }

  const hours = Math.floor(diff / 60);
  const mins = diff % 60;
  const text = `${String(hours).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;

  return { durationText: text, minutes: diff, isOvernight };
};

/**
 * Get period classification and styling based on start time
 */
const getPeriodTheme = (startTimeStr) => {
  if (!startTimeStr) return { label: 'Shift', icon: Clock, color: 'text-emerald-700 bg-emerald-50 border-emerald-200' };

  const hour = parseInt(startTimeStr.split(':')[0], 10);
  if (isNaN(hour)) {
    return { label: 'Shift', icon: Clock, color: 'text-emerald-700 bg-emerald-50 border-emerald-200' };
  }

  if (hour >= 4 && hour < 12) {
    return { label: 'Morning', icon: Sun, color: 'text-amber-700 bg-amber-50 border-amber-200' };
  }
  if (hour >= 12 && hour < 17) {
    return { label: 'Afternoon', icon: Sun, color: 'text-orange-700 bg-orange-50 border-orange-200' };
  }
  if (hour >= 17 && hour < 21) {
    return { label: 'Evening', icon: Sunset, color: 'text-indigo-700 bg-indigo-50 border-indigo-200' };
  }
  return { label: 'Night', icon: Moon, color: 'text-purple-700 bg-purple-50 border-purple-200' };
};

export default function ShiftSetting() {
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Search, filter & view state
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive'
  const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'table'

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    shift_name: '',
    start_time: '09:00',
    end_time: '13:00',
    description: '',
    status: 'active',
  });
  const [formErrors, setFormErrors] = useState({});

  const doctorId = getDoctorId();

  // Load shifts for current doctor
  const loadShifts = useCallback(async (isRefresh = false) => {
    if (!doctorId) {
      setError('Doctor ID not found in session. Please verify your login credentials.');
      setLoading(false);
      return;
    }

    if (isRefresh) setRefreshing(true);
    else setLoading(true);

    setError(null);
    try {
      const data = await fetchDoctorShifts(doctorId);
      if (data && data.success && Array.isArray(data.shifts)) {
        setShifts(data.shifts);
      } else if (Array.isArray(data)) {
        setShifts(data);
      } else {
        setShifts(data.shifts || []);
      }
    } catch (err) {
      console.error('Failed to load doctor shifts:', err);
      const errMsg = err.response?.data?.error || err.message || 'Failed to load shifts from server';
      setError(errMsg);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [doctorId]);

  useEffect(() => {
    loadShifts();
  }, [loadShifts]);

  // Open modal for Create
  const handleOpenCreateModal = () => {
    setEditingShift(null);
    setFormData({
      shift_name: '',
      start_time: '09:00',
      end_time: '13:00',
      description: '',
      status: 'active',
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  // Open modal for Edit
  const handleOpenEditModal = (shift) => {
    setEditingShift(shift);
    setFormData({
      shift_name: shift.shift_name || '',
      start_time: shift.start_time || '09:00',
      end_time: shift.end_time || '13:00',
      description: shift.description || '',
      status: shift.status || 'active',
    });
    setFormErrors({});
    setIsModalOpen(true);
  };

  // Close modal
  const handleCloseModal = () => {
    if (submitting) return;
    setIsModalOpen(false);
    setEditingShift(null);
    setFormErrors({});
  };

  // Apply a preset configuration
  const handleApplyPreset = (preset) => {
    setFormData((prev) => ({
      ...prev,
      shift_name: preset.name,
      start_time: preset.start,
      end_time: preset.end,
      description: prev.description ? prev.description : preset.desc,
    }));
    setFormErrors({});
  };

  // Form validation
  const validateForm = () => {
    const errors = {};
    if (!formData.shift_name.trim()) {
      errors.shift_name = 'Shift name is required';
    }
    if (!formData.start_time) {
      errors.start_time = 'Start time is required';
    }
    if (!formData.end_time) {
      errors.end_time = 'End time is required';
    }
    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  // Handle Form Submit (Create or Update)
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm()) return;

    setSubmitting(true);
    try {
      if (editingShift) {
        // Update shift
        const shiftId = editingShift._id;
        const res = await updateShift(shiftId, {
          shift_name: formData.shift_name,
          start_time: formData.start_time,
          end_time: formData.end_time,
          description: formData.description,
          status: formData.status,
        });

        if (res && res.success === false) {
          throw new Error(res.error || 'Failed to update shift');
        }

        Swal.fire({
          icon: 'success',
          title: 'Shift Updated',
          text: `"${formData.shift_name}" has been updated successfully.`,
          timer: 2000,
          showConfirmButton: false,
          toast: true,
          position: 'top-end',
        });
      } else {
        // Create shift
        const res = await createShift({
          doctor_id: doctorId,
          shift_name: formData.shift_name,
          start_time: formData.start_time,
          end_time: formData.end_time,
          description: formData.description,
          status: formData.status,
        });

        if (res && res.success === false) {
          throw new Error(res.error || 'Failed to create shift');
        }

        Swal.fire({
          icon: 'success',
          title: 'Shift Created',
          text: `"${formData.shift_name}" has been created successfully.`,
          timer: 2000,
          showConfirmButton: false,
          toast: true,
          position: 'top-end',
        });
      }

      handleCloseModal();
      await loadShifts(true);
    } catch (err) {
      console.error('Error saving shift:', err);
      const errMsg = err.response?.data?.error || err.message || 'Operation failed';
      Swal.fire({
        icon: 'error',
        title: 'Save Failed',
        text: errMsg,
        confirmButtonColor: '#059669',
      });
    } finally {
      setSubmitting(false);
    }
  };

  // Quick toggle status active/inactive
  const handleToggleStatus = async (shift) => {
    const newStatus = shift.status === 'active' ? 'inactive' : 'active';
    const shiftId = shift._id;

    // Optimistic UI update
    setShifts((prev) =>
      prev.map((s) => (s._id === shiftId ? { ...s, status: newStatus } : s))
    );

    try {
      const res = await updateShift(shiftId, { status: newStatus });
      if (res && res.success === false) {
        throw new Error(res.error || 'Failed to update status');
      }

      Swal.fire({
        icon: 'success',
        title: `Shift ${newStatus === 'active' ? 'Activated' : 'Deactivated'}`,
        text: `"${shift.shift_name}" is now ${newStatus}.`,
        timer: 1800,
        showConfirmButton: false,
        toast: true,
        position: 'top-end',
      });
    } catch (err) {
      console.error('Failed to toggle shift status:', err);
      // Revert optimistic update
      setShifts((prev) =>
        prev.map((s) => (s._id === shiftId ? { ...s, status: shift.status } : s))
      );
      Swal.fire({
        icon: 'error',
        title: 'Status Update Failed',
        text: err.response?.data?.error || err.message || 'Could not change status',
        confirmButtonColor: '#059669',
      });
    }
  };

  // Delete Shift
  const handleDelete = (shift) => {
    const shiftId = shift._id;
    Swal.fire({
      title: 'Delete Shift?',
      html: `Are you sure you want to delete <b>"${shift.shift_name}"</b> (${formatTime12Hour(
        shift.start_time
      )} - ${formatTime12Hour(shift.end_time)})?<br><span style="color:#ef4444; font-size: 13px;">This action cannot be undone.</span>`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: '#ef4444',
      cancelButtonColor: '#6b7280',
      confirmButtonText: 'Yes, Delete',
      cancelButtonText: 'Cancel',
      reverseButtons: true,
      focusCancel: true,
    }).then(async (result) => {
      if (result.isConfirmed) {
        try {
          const res = await deleteShift(shiftId);
          if (res && res.success === false) {
            throw new Error(res.error || 'Failed to delete shift');
          }

          setShifts((prev) => prev.filter((s) => s._id !== shiftId));

          Swal.fire({
            icon: 'success',
            title: 'Deleted',
            text: `"${shift.shift_name}" was deleted successfully.`,
            timer: 2000,
            showConfirmButton: false,
            toast: true,
            position: 'top-end',
          });
        } catch (err) {
          console.error('Error deleting shift:', err);
          Swal.fire({
            icon: 'error',
            title: 'Delete Failed',
            text: err.response?.data?.error || err.message || 'Could not delete shift',
            confirmButtonColor: '#059669',
          });
        }
      }
    });
  };

  // Filtered shifts calculation
  const filteredShifts = useMemo(() => {
    return shifts.filter((shift) => {
      // Status filter
      if (statusFilter !== 'all') {
        const currentStatus = (shift.status || 'active').toLowerCase();
        if (currentStatus !== statusFilter) return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const nameMatch = (shift.shift_name || '').toLowerCase().includes(query);
        const descMatch = (shift.description || '').toLowerCase().includes(query);
        const timeMatch = `${shift.start_time || ''} ${shift.end_time || ''}`.includes(query);
        if (!nameMatch && !descMatch && !timeMatch) return false;
      }

      return true;
    });
  }, [shifts, statusFilter, searchQuery]);

  // Summary statistics
  const stats = useMemo(() => {
    const total = shifts.length;
    const active = shifts.filter((s) => (s.status || 'active').toLowerCase() === 'active').length;
    const inactive = total - active;

    let totalMinutes = 0;
    shifts.forEach((s) => {
      if ((s.status || 'active').toLowerCase() === 'active') {
        const { minutes } = getShiftDuration(s.start_time, s.end_time);
        totalMinutes += minutes;
      }
    });

    const hrs = Math.floor(totalMinutes / 60);
    const mins = totalMinutes % 60;
    const totalHours = `${String(hrs).padStart(2, '0')}h ${String(mins).padStart(2, '0')}m`;

    return { total, active, inactive, totalHours };
  }, [shifts]);

  // Live modal duration preview
  const formDurationInfo = useMemo(() => {
    return getShiftDuration(formData.start_time, formData.end_time);
  }, [formData.start_time, formData.end_time]);

  return (
    <div className="w-full p-4 sm:p-6 bg-slate-50 min-h-[500px] font-sans">
      {/* Top Header Card */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-200/80 p-5 mb-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 rounded-xl bg-gradient-to-tr from-emerald-600 to-teal-500 text-white flex items-center justify-center shadow-md shadow-emerald-500/20 shrink-0">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
                  Shift Timing Management
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
                  Doctor Settings
                </span>
              </div>
              <p className="text-sm text-gray-500 mt-1">
                Configure consultation shifts, working hours, and roster timings for seamless appointments.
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
          <div className="flex items-center gap-2.5 self-start md:self-center shrink-0">
            <button
              onClick={() => loadShifts(true)}
              disabled={refreshing || loading}
              title="Refresh Shift List"
              className="p-2.5 text-gray-600 hover:text-emerald-700 bg-gray-50 hover:bg-emerald-50 border border-gray-200 rounded-xl transition-all duration-200 active:scale-95 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin text-emerald-600' : ''}`} />
            </button>

            <button
              onClick={handleOpenCreateModal}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl shadow-md shadow-emerald-600/25 transition-all duration-200 active:scale-95 hover:shadow-lg hover:shadow-emerald-600/30"
            >
              <Plus className="w-4 h-4" />
              <span>Create Shift</span>
            </button>
          </div>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Total Shifts</p>
            <p className="text-2xl font-bold text-gray-900 mt-1">{stats.total}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <Layers className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Active Shifts</p>
            <p className="text-2xl font-bold text-emerald-600 mt-1">{stats.active}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Inactive Shifts</p>
            <p className="text-2xl font-bold text-gray-400 mt-1">{stats.inactive}</p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-gray-100 text-gray-500 flex items-center justify-center">
            <XCircle className="w-5 h-5" />
          </div>
        </div>

        <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-gray-500 uppercase tracking-wider">Active Hours</p>
            <p className="text-xl font-bold text-teal-600 mt-1">
              {stats.totalHours} <span className="text-xs font-normal text-gray-500">/ day</span>
            </p>
          </div>
          <div className="w-10 h-10 rounded-lg bg-teal-50 text-teal-600 flex items-center justify-center">
            <Clock4 className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* Search, Filter & Controls Toolbar */}
      <div className="bg-white rounded-xl border border-gray-200/80 p-3.5 mb-6 shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
        {/* Search */}
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search shift name or timings..."
            className="w-full pl-10 pr-9 py-2 text-sm bg-gray-50 focus:bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-emerald-500 transition-colors"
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

        {/* Filter Pills & View Switcher */}
        <div className="flex items-center gap-3 w-full sm:w-auto justify-between sm:justify-end">
          {/* Status Filter */}
          <div className="flex items-center bg-gray-100 p-1 rounded-lg text-xs font-medium text-gray-600">
            <button
              onClick={() => setStatusFilter('all')}
              className={`px-3 py-1.5 rounded-md transition-all ${
                statusFilter === 'all'
                  ? 'bg-white text-emerald-700 shadow-xs font-semibold'
                  : 'hover:text-gray-900'
              }`}
            >
              All ({shifts.length})
            </button>
            <button
              onClick={() => setStatusFilter('active')}
              className={`px-3 py-1.5 rounded-md transition-all ${
                statusFilter === 'active'
                  ? 'bg-white text-emerald-700 shadow-xs font-semibold'
                  : 'hover:text-gray-900'
              }`}
            >
              Active ({stats.active})
            </button>
            <button
              onClick={() => setStatusFilter('inactive')}
              className={`px-3 py-1.5 rounded-md transition-all ${
                statusFilter === 'inactive'
                  ? 'bg-white text-emerald-700 shadow-xs font-semibold'
                  : 'hover:text-gray-900'
              }`}
            >
              Inactive ({stats.inactive})
            </button>
          </div>

          {/* View Mode Toggle */}
          <div className="flex items-center border border-gray-200 bg-gray-50 rounded-lg p-0.5">
            <button
              onClick={() => setViewMode('grid')}
              title="Card Grid View"
              className={`p-1.5 rounded-md transition-colors ${
                viewMode === 'grid'
                  ? 'bg-white text-emerald-600 shadow-xs'
                  : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              <Grid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('table')}
              title="List Table View"
              className={`p-1.5 rounded-md transition-colors ${
                viewMode === 'table'
                  ? 'bg-white text-emerald-600 shadow-xs'
                  : 'text-gray-400 hover:text-gray-600'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-800 p-4 rounded-xl mb-6 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div className="flex-1">
            <h4 className="text-sm font-semibold">Error Loading Shifts</h4>
            <p className="text-xs text-red-700 mt-0.5">{error}</p>
          </div>
          <button
            onClick={() => loadShifts(true)}
            className="text-xs font-semibold underline hover:no-underline text-red-700"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Content Area */}
      {loading ? (
        // Loading Skeleton
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-xs animate-pulse space-y-4"
            >
              <div className="flex items-center justify-between">
                <div className="h-6 w-36 bg-gray-200 rounded-md" />
                <div className="h-5 w-16 bg-gray-200 rounded-full" />
              </div>
              <div className="h-10 w-full bg-gray-100 rounded-xl" />
              <div className="h-4 w-48 bg-gray-200 rounded-md" />
              <div className="pt-3 border-t border-gray-100 flex justify-between">
                <div className="h-8 w-20 bg-gray-200 rounded-lg" />
                <div className="h-8 w-20 bg-gray-200 rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      ) : filteredShifts.length === 0 ? (
        // Empty State
        <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-12 text-center max-w-xl mx-auto shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <Clock className="w-8 h-8" />
          </div>
          <h3 className="text-lg font-bold text-gray-900">
            {shifts.length === 0 ? 'No Shifts Configured Yet' : 'No Matching Shifts Found'}
          </h3>
          <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">
            {shifts.length === 0
              ? 'Create your first shift timing (e.g. Morning OPD, Evening Clinic) to organize appointment slots and doctor schedules.'
              : 'Try clearing your search term or changing the status filter to see other shifts.'}
          </p>
          <div className="mt-6">
            {shifts.length === 0 ? (
              <button
                onClick={handleOpenCreateModal}
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl shadow-md shadow-emerald-600/20 transition-all duration-200"
              >
                <Plus className="w-4 h-4" />
                <span>Create Your First Shift</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setStatusFilter('all');
                }}
                className="inline-flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-medium rounded-xl transition"
              >
                <span>Clear Filters</span>
              </button>
            )}
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        // Grid View
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredShifts.map((shift) => {
            const period = getPeriodTheme(shift.start_time);
            const duration = getShiftDuration(shift.start_time, shift.end_time);
            const PeriodIcon = period.icon;
            const isActive = (shift.status || 'active').toLowerCase() === 'active';

            return (
              <div
                key={shift._id}
                className={`bg-white rounded-2xl border transition-all duration-200 hover:shadow-md relative overflow-hidden flex flex-col justify-between ${
                  isActive
                    ? 'border-gray-200/90 hover:border-emerald-300'
                    : 'border-gray-200/60 opacity-80 bg-gray-50/50'
                }`}
              >
                {/* Accent Top Border */}
                <div
                  className={`h-1.5 w-full ${
                    isActive ? 'bg-gradient-to-r from-emerald-500 to-teal-400' : 'bg-gray-300'
                  }`}
                />

                <div className="p-5">
                  {/* Card Header: Name & Status */}
                  <div className="flex items-start justify-between gap-3 mb-3">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${period.color}`}
                        >
                          <PeriodIcon className="w-3 h-3" />
                          {period.label}
                        </span>
                        {duration.isOvernight && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-purple-100 text-purple-700 border border-purple-200">
                            <Moon className="w-3 h-3" /> Overnight
                          </span>
                        )}
                      </div>
                      <h3 className="text-lg font-bold text-gray-900 tracking-tight leading-snug">
                        {shift.shift_name}
                      </h3>
                    </div>

                    {/* Status Pill Toggle */}
                    <button
                      onClick={() => handleToggleStatus(shift)}
                      title={`Click to ${isActive ? 'deactivate' : 'activate'}`}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer transition-all duration-200 select-none ${
                        isActive
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                          : 'bg-gray-100 text-gray-500 border border-gray-200 hover:bg-gray-200'
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isActive ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'
                        }`}
                      />
                      <span>{isActive ? 'Active' : 'Inactive'}</span>
                    </button>
                  </div>

                  {/* Time Badge Card */}
                  <div className="bg-slate-50 border border-slate-100 rounded-xl p-3 my-3">
                    <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                      <span>Working Hours</span>
                      <span className="font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
                        ⏱️ {duration.durationText}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-base sm:text-lg font-extrabold text-gray-800">
                        {formatTime12Hour(shift.start_time)}
                      </span>
                      <span className="text-gray-400 text-sm font-semibold px-2">to</span>
                      <span className="text-base sm:text-lg font-extrabold text-gray-800">
                        {formatTime12Hour(shift.end_time)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between mt-1 text-[11px] text-gray-400 font-mono">
                      <span>{shift.start_time} (24h)</span>
                      <span>{shift.end_time} (24h)</span>
                    </div>
                  </div>

                  {/* Description */}
                  {shift.description ? (
                    <p className="text-xs text-gray-600 line-clamp-2 mt-2 leading-relaxed">
                      {shift.description}
                    </p>
                  ) : (
                    <p className="text-xs text-gray-400 italic mt-2">No description provided.</p>
                  )}
                </div>

                {/* Card Actions Footer */}
                <div className="px-5 py-3 bg-gray-50/80 border-t border-gray-100 flex items-center justify-between mt-auto">
                  <span className="text-[11px] text-gray-400 font-mono">
                    ID: {shift._id ? shift._id.substring(shift._id.length - 6) : '---'}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => handleOpenEditModal(shift)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors active:scale-95"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      onClick={() => handleDelete(shift)}
                      className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 border border-transparent hover:border-red-200 rounded-lg transition-colors active:scale-95"
                      title="Delete Shift"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        // Table View
        <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  <th className="py-3.5 px-4">Shift Name</th>
                  <th className="py-3.5 px-4">Period</th>
                  <th className="py-3.5 px-4">Time Interval (12h)</th>
                  <th className="py-3.5 px-4">24h Format</th>
                  <th className="py-3.5 px-4">Duration</th>
                  <th className="py-3.5 px-4">Description</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredShifts.map((shift) => {
                  const period = getPeriodTheme(shift.start_time);
                  const duration = getShiftDuration(shift.start_time, shift.end_time);
                  const PeriodIcon = period.icon;
                  const isActive = (shift.status || 'active').toLowerCase() === 'active';

                  return (
                    <tr
                      key={shift._id}
                      className="hover:bg-slate-50/80 transition-colors group"
                    >
                      <td className="py-3 px-4 font-bold text-gray-900">
                        {shift.shift_name}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${period.color}`}
                        >
                          <PeriodIcon className="w-3 h-3" />
                          {period.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-semibold text-gray-800">
                        {formatTime12Hour(shift.start_time)} - {formatTime12Hour(shift.end_time)}
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-gray-500">
                        {shift.start_time} - {shift.end_time}
                      </td>
                      <td className="py-3 px-4 font-medium text-emerald-700">
                        {duration.durationText}
                        {duration.isOvernight && (
                          <span className="ml-1.5 text-[11px] text-purple-600 font-normal">
                            (Overnight)
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-xs text-gray-500 max-w-xs truncate">
                        {shift.description || '--'}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          onClick={() => handleToggleStatus(shift)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer transition select-none ${
                            isActive
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                              : 'bg-gray-100 text-gray-500 border border-gray-200 hover:bg-gray-200'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isActive ? 'bg-emerald-500' : 'bg-gray-400'
                            }`}
                          />
                          <span>{isActive ? 'Active' : 'Inactive'}</span>
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            onClick={() => handleOpenEditModal(shift)}
                            className="p-1.5 text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                            title="Edit Shift"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(shift)}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition"
                            title="Delete Shift"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create / Edit Shift Modal */}
      {isModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50 backdrop-blur-xs transition-opacity duration-200"
          onClick={handleCloseModal}
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-title"
        >
          <div
            className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 sm:p-7 border border-gray-200 transform transition-all duration-200 max-h-[92vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
                  {editingShift ? <Edit3 className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
                </div>
                <div>
                  <h3 id="modal-title" className="text-lg font-bold text-gray-900">
                    {editingShift ? 'Edit Shift Timing' : 'Create New Shift'}
                  </h3>
                  <p className="text-xs text-gray-500">
                    {editingShift
                      ? 'Update shift configuration and hours'
                      : 'Define consultation timings and availability'}
                  </p>
                </div>
              </div>
              <button
                onClick={handleCloseModal}
                disabled={submitting}
                className="text-gray-400 hover:text-gray-600 p-1 rounded-lg transition hover:bg-gray-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Quick Presets (Only when creating) */}
            {!editingShift && (
              <div className="mt-4 pt-1">
                <div className="flex items-center gap-1.5 mb-2">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Quick Presets
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SHIFT_PRESETS.map((preset) => (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => handleApplyPreset(preset)}
                      className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition-colors"
                    >
                      {preset.name} ({preset.start}-{preset.end})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {/* Shift Name */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Shift Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g., Morning OPD, Evening Clinic, Night Duty"
                  value={formData.shift_name}
                  onChange={(e) => {
                    setFormData({ ...formData, shift_name: e.target.value });
                    if (formErrors.shift_name) {
                      setFormErrors({ ...formErrors, shift_name: null });
                    }
                  }}
                  className={`w-full px-3.5 py-2.5 text-sm bg-gray-50 focus:bg-white border rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition ${
                    formErrors.shift_name
                      ? 'border-red-500 focus:ring-red-500'
                      : 'border-gray-200'
                  }`}
                  required
                />
                {formErrors.shift_name && (
                  <p className="text-xs text-red-600 mt-1">{formErrors.shift_name}</p>
                )}
              </div>

              {/* Start & End Times */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    Start Time <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="time"
                    value={formData.start_time}
                    onChange={(e) => setFormData({ ...formData, start_time: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm font-semibold bg-gray-50 focus:bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition"
                    required
                  />
                  <span className="text-[11px] text-gray-500 mt-0.5 block font-medium">
                    {formatTime12Hour(formData.start_time)}
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                    End Time <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="time"
                    value={formData.end_time}
                    onChange={(e) => setFormData({ ...formData, end_time: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm font-semibold bg-gray-50 focus:bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition"
                    required
                  />
                  <span className="text-[11px] text-gray-500 mt-0.5 block font-medium">
                    {formatTime12Hour(formData.end_time)}
                  </span>
                </div>
              </div>

              {/* Live Duration Calculation Box */}
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-semibold text-emerald-900">
                    Computed Duration:
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-emerald-700">
                    {formDurationInfo.durationText}
                  </span>
                  {formDurationInfo.isOvernight && (
                    <span className="text-[10px] font-semibold bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full border border-purple-200">
                      🌙 Crosses Midnight
                    </span>
                  )}
                </div>
              </div>

              {/* Status Selector */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1.5">
                  Status
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, status: 'active' })}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                      formData.status === 'active'
                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-xs'
                        : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Active</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, status: 'inactive' })}
                    className={`py-2 px-3 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition ${
                      formData.status === 'inactive'
                        ? 'bg-gray-700 text-white border-gray-700 shadow-xs'
                        : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                    }`}
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Inactive</span>
                  </button>
                </div>
              </div>

              {/* Description (Optional) */}
              <div>
                <label className="block text-xs font-bold text-gray-700 uppercase tracking-wider mb-1">
                  Description / Notes <span className="text-gray-400 font-normal">(Optional)</span>
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g., General walk-in patients, rounds and appointments"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm bg-gray-50 focus:bg-white border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 transition resize-none"
                />
              </div>

              {/* Form Actions */}
              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={handleCloseModal}
                  disabled={submitting}
                  className="px-4 py-2.5 rounded-xl border border-gray-300 text-sm font-semibold text-gray-700 hover:bg-gray-50 transition active:scale-95 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl shadow-md shadow-emerald-600/25 transition-all duration-200 active:scale-95 disabled:opacity-50"
                >
                  {submitting && <RefreshCw className="w-4 h-4 animate-spin" />}
                  <span>{editingShift ? 'Save Changes' : 'Create Shift'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
