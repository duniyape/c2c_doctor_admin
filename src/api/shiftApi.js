import axios from 'axios';
import Cookies from 'js-cookie';

// Ensure the base URL correctly points to the /c2c_app/ prefix as specified in the backend requirements
const getBaseApiUrl = () => {
  const envUrl = import.meta.env.VITE_API_URL || 'http://192.168.29.39:5001';
  const cleanUrl = envUrl.trim().replace(/\/+$/, '');
  return cleanUrl.endsWith('/c2c_app') ? cleanUrl : `${cleanUrl}/c2c_app`;
};

const getHeaders = () => ({
  'Content-Type': 'application/json',
  'ngrok-skip-browser-warning': 'true',
  'x-api-key': '1234',
});

/**
 * Returns the currently active doctor ID from cookies or localStorage
 */
export const getDoctorId = () => {
  const user = Cookies.get('user');
  if (user && user !== 'undefined' && user !== 'null') {
    return user;
  }
  const doctorId = Cookies.get('doctorId') || Cookies.get('EmpID');
  if (doctorId && doctorId !== 'undefined' && doctorId !== 'null') {
    return doctorId;
  }
  return '';
};

/**
 * GET /c2c_app/get_shifts/<string:doctor_id>
 */
export const fetchDoctorShifts = async (doctorId) => {
  const docId = doctorId || getDoctorId();
  if (!docId) {
    throw new Error('Doctor ID not found. Please ensure you are logged in.');
  }

  const baseUrl = getBaseApiUrl();
  const url = `${baseUrl}/get_shifts/${encodeURIComponent(docId)}`;

  const response = await axios.get(url, {
    headers: getHeaders(),
    timeout: 10000,
  });

  return response.data;
};

/**
 * POST /c2c_app/create_shift
 * Payload: { doctor_id, shift_name, start_time, end_time, description?, status? }
 */
export const createShift = async (shiftData) => {
  const baseUrl = getBaseApiUrl();
  const url = `${baseUrl}/create_shift`;

  const payload = {
    doctor_id: String(shiftData.doctor_id || getDoctorId()).trim(),
    shift_name: String(shiftData.shift_name || '').trim(),
    start_time: shiftData.start_time,
    end_time: shiftData.end_time,
    description: shiftData.description ? String(shiftData.description).trim() : '',
    status: shiftData.status || 'active',
  };

  const response = await axios.post(url, payload, {
    headers: getHeaders(),
    timeout: 10000,
  });

  return response.data;
};

/**
 * PUT /c2c_app/update_shift/<string:id>
 * Payload allowed: shift_name, start_time, end_time, description, status
 */
export const updateShift = async (shiftId, updateData) => {
  if (!shiftId) {
    throw new Error('Shift ID is required for update');
  }

  const baseUrl = getBaseApiUrl();
  const url = `${baseUrl}/update_shift/${shiftId}`;

  const payload = {};
  if (updateData.shift_name !== undefined) {
    payload.shift_name = String(updateData.shift_name).trim();
  }
  if (updateData.start_time !== undefined) {
    payload.start_time = updateData.start_time;
  }
  if (updateData.end_time !== undefined) {
    payload.end_time = updateData.end_time;
  }
  if (updateData.description !== undefined) {
    payload.description = String(updateData.description).trim();
  }
  if (updateData.status !== undefined) {
    payload.status = updateData.status;
  }

  const response = await axios.put(url, payload, {
    headers: getHeaders(),
    timeout: 10000,
  });

  return response.data;
};

/**
 * DELETE /c2c_app/delete_shift/<string:id>
 */
export const deleteShift = async (shiftId) => {
  if (!shiftId) {
    throw new Error('Shift ID is required for deletion');
  }

  const baseUrl = getBaseApiUrl();
  const url = `${baseUrl}/delete_shift/${shiftId}`;

  const response = await axios.delete(url, {
    headers: getHeaders(),
    timeout: 10000,
  });

  return response.data;
};
