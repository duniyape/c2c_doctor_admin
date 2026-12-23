import React, { useState, useEffect, useCallback } from 'react';
import StaffList from './StaffList';
import ViewStaffModal from './ViewStaffModal';
import AddStaffModal from './AddStaffModal';
import {
  fetchStaffList,
  createStaff,
  updateStaff,
  toggleStaffStatus,
  getDoctorId
} from '../../api/staffApi';
import { fetchDoctorShifts } from '../../api/shiftApi';
import Swal from 'sweetalert2';

function Staff() {
  // Modal states
  const [isViewOpen, setIsViewOpen] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [selectedStaff, setSelectedStaff] = useState(null);

  // Data states
  const [staffList, setStaffList] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [loading, setLoading] = useState(true);

  // Fetch staff list for current doctor
  const loadStaffData = useCallback(async () => {
    const doctorId = getDoctorId();
    if (!doctorId) {
      console.warn('Doctor ID is not available in cookies.');
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const res = await fetchStaffList(doctorId);
      let list = [];
      if (res && Array.isArray(res.data)) {
        list = res.data;
      } else if (Array.isArray(res)) {
        list = res;
      } else if (res && Array.isArray(res.staff)) {
        list = res.staff;
      }
      setStaffList(list);
    } catch (err) {
      console.error('Failed to fetch staff list:', err);
      Swal.fire({
        icon: 'error',
        title: 'Error Loading Staff',
        text: err.response?.data?.error || err.message || 'Could not load staff list.',
        confirmButtonColor: '#0d9488',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  // Fetch shifts for current doctor
  const loadShifts = useCallback(async () => {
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
      console.warn('Could not load shifts:', err);
    }
  }, []);

  useEffect(() => {
    loadStaffData();
    loadShifts();
  }, [loadStaffData, loadShifts]);

  // --- Handlers ---

  // 1. Click Eye Icon -> Open View Modal
  const handleViewClick = (staff) => {
    setSelectedStaff(staff);
    setIsViewOpen(true);
  };

  // 2. Click "Add New Staff" Button -> Open Form
  const handleAddNewClick = () => {
    setSelectedStaff(null);
    setIsFormOpen(true);
  };

  // 3. Click "Edit Details"
  const handleEditDetailsClick = (staff) => {
    setIsViewOpen(false);
    setSelectedStaff(staff);
    setIsFormOpen(true);
  };

  // 4. Toggle Active / Inactive Status
  const handleToggleStatus = async (staff) => {
    if (!staff || !staff._id) return;
    const currentStatus = staff.status || 'active';
    const newStatus = currentStatus === 'active' ? 'inactive' : 'active';
    const actionWord = newStatus === 'active' ? 'activate' : 'deactivate';

    const result = await Swal.fire({
      title: `${newStatus === 'active' ? 'Activate' : 'Deactivate'} Staff?`,
      text: `Are you sure you want to ${actionWord} "${staff.name || 'this staff member'}"?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonColor: newStatus === 'active' ? '#0d9488' : '#e11d48',
      cancelButtonColor: '#64748b',
      confirmButtonText: `Yes, ${actionWord}`,
      cancelButtonText: 'Cancel',
    });

    if (result.isConfirmed) {
      try {
        await toggleStaffStatus(staff._id, newStatus);
        Swal.fire({
          icon: 'success',
          title: `Staff ${newStatus === 'active' ? 'Activated' : 'Deactivated'}`,
          text: `Status updated to ${newStatus} successfully.`,
          timer: 2000,
          showConfirmButton: false,
        });

        // Update local state and selected staff if modal open
        setStaffList((prev) =>
          prev.map((s) => (s._id === staff._id ? { ...s, status: newStatus } : s))
        );
        if (selectedStaff && selectedStaff._id === staff._id) {
          setSelectedStaff((prev) => ({ ...prev, status: newStatus }));
        }
      } catch (err) {
        console.error('Failed to toggle status:', err);
        Swal.fire({
          icon: 'error',
          title: 'Update Failed',
          text: err.response?.data?.error || err.message || 'Could not update status.',
          confirmButtonColor: '#0d9488',
        });
      }
    }
  };

  // 5. Save Staff (Add or Edit)
  const handleSaveStaff = async (formData) => {
    const doctorId = getDoctorId();

    try {
      if (selectedStaff && (selectedStaff._id || formData._id)) {
        // === UPDATE STAFF ===
        const staffId = selectedStaff._id || formData._id;
        const res = await updateStaff(staffId, {
          ...formData,
          doctor_id: doctorId,
        });

        Swal.fire({
          title: 'Updated Successfully!',
          text: res?.message || 'Staff member details have been updated.',
          icon: 'success',
          confirmButtonColor: '#0d9488',
        });

        setIsFormOpen(false);
        loadStaffData();
      } else {
        // === CREATE STAFF ===
        const res = await createStaff({
          ...formData,
          doctor_id: doctorId,
        });

        const createdId = res?.staff_id || res?.data?.staffId || res?.data?.EmpID || '';
        Swal.fire({
          title: 'Staff Created!',
          text: createdId
            ? `Staff member created successfully with ID: ${createdId}`
            : 'Staff member created successfully.',
          icon: 'success',
          confirmButtonColor: '#0d9488',
        });

        setIsFormOpen(false);
        loadStaffData();
      }
    } catch (err) {
      console.error('Save staff error:', err);
      const statusCode = err.response?.status;
      const errorMsg = err.response?.data?.error || err.message || 'An unexpected error occurred.';

      if (statusCode === 409) {
        Swal.fire({
          title: 'Duplicate Staff Member',
          text: errorMsg,
          icon: 'warning',
          confirmButtonColor: '#0d9488',
        });
      } else if (statusCode === 400) {
        Swal.fire({
          title: 'Invalid Details',
          text: errorMsg,
          icon: 'error',
          confirmButtonColor: '#0d9488',
        });
      } else {
        Swal.fire({
          title: 'Operation Failed',
          text: errorMsg,
          icon: 'error',
          confirmButtonColor: '#0d9488',
        });
      }
    }
  };

  return (
    <div>
      <StaffList
        staffData={staffList}
        shifts={shifts}
        loading={loading}
        onAddClick={handleAddNewClick}
        onViewClick={handleViewClick}
        onEditClick={handleEditDetailsClick}
        onToggleStatus={handleToggleStatus}
        onRefresh={loadStaffData}
      />

      {/* 1. View Staff Details Modal */}
      <ViewStaffModal
        isOpen={isViewOpen}
        onClose={() => setIsViewOpen(false)}
        staff={selectedStaff}
        onEditDetails={handleEditDetailsClick}
        onToggleStatus={handleToggleStatus}
      />

      {/* 2. Add / Edit Staff Modal */}
      <AddStaffModal
        isOpen={isFormOpen}
        onClose={() => setIsFormOpen(false)}
        onSave={handleSaveStaff}
        initialData={selectedStaff}
      />
    </div>
  );
}

export default Staff;
