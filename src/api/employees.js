import api from './axios';

/**
 * Fetches all employees for a given outlet ID.
 * @param {string} outletId
 */
export async function fetchOutletEmployees(outletId) {
  return api.post('/outlet/employees/list', { outletId });
}

/**
 * Registers a new employee for the outlet.
 * @param {object} employeeData
 */
export async function createOutletEmployee(employeeData) {
  return api.post(`/outlet/employees`, employeeData);
}

/**
 * Updates the salary configuration of an employee.
 * @param {string} empId
 * @param {object} salaryData
 */
export async function updateEmployeeSalary(empId, salaryData) {
  return api.patch(`/outlet/employees/${empId}/salary`, salaryData);
}

/**
 * Fetches all employees with their salaries for a given outlet ID.
 * @param {string} outletId
 */
export async function fetchEmployeesWithSalary(outletId) {
  return api.post('/manager/employees/list', { outletId }, {ignoreLocationScope:true});
}

export async function fetchManagerEmployees(outletId) {
  return api.post('/manager/employees/list', { outletId }, {ignoreLocationScope:true});
}

export async function createManagerEmployee(employeeData) {
  return api.post('/manager/employees', employeeData);
}

export async function fetchOutlets(config = {}) {
  return api.get('/outlets', config);
}

export async function createOutlet(outletData) {
  return api.post('/outlets/create', outletData);
}

export async function fetchProductGroups() {
  return api.get('/product-groups');
}

export async function deleteOutlet(outletId) {
  return api.delete(`/outlets/${encodeURIComponent(outletId)}`);
}

export async function fetchOutletIncentives(outletId, month, payroll = false) {
  return api.get('/manager/incentives', { params: { outletId, month, ...(payroll ? { payroll: 1 } : {}) }, ignoreLocationScope:true });
}

export async function fetchManagerAttendance(outletId, period, date) {
  return api.get('/manager/attendance', { params: { outletId, period, date }, ignoreLocationScope:true });
}

export async function reassignEmployee(empId, fromOutletId, toOutletId) {
  return api.post(`/manager/employees/${encodeURIComponent(empId)}/reassign`, { fromOutletId, toOutletId });
}

export async function fetchOutletProductGroups(outletId) {
  return api.get(`/manager/outlets/${encodeURIComponent(outletId)}/product-groups`);
}

export async function assignOutletProductGroups(outletId, groupIds, productAccessVersion) {
  return api.post(`/manager/outlets/${encodeURIComponent(outletId)}/product-groups`, { groupIds, mode:'REPLACE', productAccessVersion });
}

export async function fetchEmployeeAdvances(empId, outletId, month) {
  return api.get(`/manager/employees/${encodeURIComponent(empId)}/advances`, { params: { outletId, month }, ignoreLocationScope:true });
}
export async function recordEmployeeAdvance(empId, data) {
  return api.post(`/manager/employees/${encodeURIComponent(empId)}/advances`, data);
}

export async function updateOutletRegion(outletId, locationName) {
  return api.patch(`/manager/outlets/${encodeURIComponent(outletId)}/region`, {locationName});
}

export async function fetchEmployeeBank(empId, outletId) {
  return api.get(`/manager/employees/${encodeURIComponent(empId)}/bank`, {params:{outletId}});
}
export async function updateEmployeeBank(empId, details) {
  return api.patch(`/manager/employees/${encodeURIComponent(empId)}/bank`, details);
}

export function updateEmployeeWorkType(empId, outletId, workType, previousWorkType) {
  return api.patch(`/manager/employees/${encodeURIComponent(empId)}/work-type`, {
    outletId, workType, previousWorkType,
  });
}

export function resolveMissedCheckout(data) {
  return api.patch('/manager/attendance', data, { ignoreLocationScope: true });
}

export const updateEmployeeStatus = (empId, outletId, employmentStatus, previousEmploymentStatus) =>
  api.patch(`/manager/employees/${encodeURIComponent(empId)}/status`, {
    outletId, employmentStatus, previousEmploymentStatus,
  }, { ignoreLocationScope: true });
