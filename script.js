'use strict';

/* =========================================================
   APP MODULE (IIFE to avoid polluting global scope)
========================================================= */
const AttendanceApp = (function () {

  /* -------------------- STATE -------------------- */
  let employees = [];      // array of employee record objects
  let editingId = null;    // holds Employee ID currently being edited, or null
  let pendingDeleteId = null; // holds Employee ID pending delete confirmation

  /* -------------------- DOM REFERENCES -------------------- */
  const dom = {};

  function cacheDom() {
    dom.currentDate = document.getElementById('currentDate');
    dom.currentClock = document.getElementById('currentClock');

    dom.totalEmployees = document.getElementById('totalEmployees');
    dom.avgAttendance = document.getElementById('avgAttendance');
    dom.excellentCount = document.getElementById('excellentCount');
    dom.poorCount = document.getElementById('poorCount');

    dom.form = document.getElementById('attendanceForm');
    dom.formHeading = document.getElementById('formHeading');
    dom.editIndex = document.getElementById('editIndex');

    dom.empId = document.getElementById('empId');
    dom.empName = document.getElementById('empName');
    dom.empDept = document.getElementById('empDept');
    dom.workingDays = document.getElementById('workingDays');
    dom.presentDays = document.getElementById('presentDays');
    dom.leaveDays = document.getElementById('leaveDays');

    dom.empIdError = document.getElementById('empIdError');
    dom.empNameError = document.getElementById('empNameError');
    dom.empDeptError = document.getElementById('empDeptError');
    dom.workingDaysError = document.getElementById('workingDaysError');
    dom.presentDaysError = document.getElementById('presentDaysError');
    dom.leaveDaysError = document.getElementById('leaveDaysError');

    dom.addBtn = document.getElementById('addBtn');
    dom.resetBtn = document.getElementById('resetBtn');

    dom.searchInput = document.getElementById('searchInput');
    dom.statusFilter = document.getElementById('statusFilter');
    dom.exportBtn = document.getElementById('exportBtn');

    dom.tableBody = document.getElementById('tableBody');
    dom.emptyState = document.getElementById('emptyState');

    dom.modalOverlay = document.getElementById('modalOverlay');
    dom.confirmDeleteBtn = document.getElementById('confirmDeleteBtn');
    dom.cancelDeleteBtn = document.getElementById('cancelDeleteBtn');

    dom.toast = document.getElementById('toast');
  }

  /* -------------------- CLOCK / DATE -------------------- */
  function startClock() {
    updateClock();
    setInterval(updateClock, 1000);
  }

  function updateClock() {
    const now = new Date();

    const dateOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
    dom.currentDate.textContent = now.toLocaleDateString('en-US', dateOptions);

    let hours = now.getHours();
    const minutes = now.getMinutes().toString().padStart(2, '0');
    const seconds = now.getSeconds().toString().padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12;
    hours = hours === 0 ? 12 : hours;
    dom.currentClock.textContent = `${hours.toString().padStart(2, '0')}:${minutes}:${seconds} ${ampm}`;
  }

  /* -------------------- TOAST -------------------- */
  let toastTimer = null;
  function showToast(message, isError) {
    dom.toast.textContent = message;
    dom.toast.classList.toggle('error', !!isError);
    dom.toast.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      dom.toast.classList.remove('show');
    }, 2600);
  }

  /* -------------------- VALIDATION -------------------- */
  function clearErrors() {
    [dom.empIdError, dom.empNameError, dom.empDeptError,
     dom.workingDaysError, dom.presentDaysError, dom.leaveDaysError].forEach(el => {
      el.textContent = '';
    });
    [dom.empId, dom.empName, dom.empDept, dom.workingDays, dom.presentDays, dom.leaveDays].forEach(el => {
      el.classList.remove('invalid');
    });
  }

  function setError(inputEl, errorEl, message) {
    inputEl.classList.add('invalid');
    errorEl.textContent = message;
  }

  function validateForm(data) {
    clearErrors();
    let isValid = true;

    // Employee ID: mandatory + unique (excluding the record being edited)
    if (!data.empId) {
      setError(dom.empId, dom.empIdError, 'Employee ID is required.');
      isValid = false;
    } else {
      const duplicate = employees.some(emp =>
        emp.empId.toLowerCase() === data.empId.toLowerCase() && emp.empId !== editingId
      );
      if (duplicate) {
        setError(dom.empId, dom.empIdError, 'Employee ID already exists.');
        isValid = false;
      }
    }

    // Employee Name: mandatory, letters and spaces only
    if (!data.empName) {
      setError(dom.empName, dom.empNameError, 'Employee Name is required.');
      isValid = false;
    } else if (!/^[A-Za-z\s]+$/.test(data.empName)) {
      setError(dom.empName, dom.empNameError, 'Only letters and spaces are allowed.');
      isValid = false;
    }

    // Department: mandatory
    if (!data.empDept) {
      setError(dom.empDept, dom.empDeptError, 'Please select a department.');
      isValid = false;
    }

    // Working Days: mandatory, > 0
    if (data.workingDaysRaw === '') {
      setError(dom.workingDays, dom.workingDaysError, 'Working Days is required.');
      isValid = false;
    } else if (isNaN(data.workingDays) || data.workingDays <= 0) {
      setError(dom.workingDays, dom.workingDaysError, 'Working Days must be greater than 0.');
      isValid = false;
    }

    // Present Days: mandatory, cannot exceed Working Days
    if (data.presentDaysRaw === '') {
      setError(dom.presentDays, dom.presentDaysError, 'Present Days is required.');
      isValid = false;
    } else if (isNaN(data.presentDays) || data.presentDays < 0) {
      setError(dom.presentDays, dom.presentDaysError, 'Present Days cannot be negative.');
      isValid = false;
    } else if (!isNaN(data.workingDays) && data.presentDays > data.workingDays) {
      setError(dom.presentDays, dom.presentDaysError, 'Present Days cannot exceed Working Days.');
      isValid = false;
    }

    // Leave Days: mandatory, cannot exceed Working Days
    if (data.leaveDaysRaw === '') {
      setError(dom.leaveDays, dom.leaveDaysError, 'Leave Days is required.');
      isValid = false;
    } else if (isNaN(data.leaveDays) || data.leaveDays < 0) {
      setError(dom.leaveDays, dom.leaveDaysError, 'Leave Days cannot be negative.');
      isValid = false;
    } else if (!isNaN(data.workingDays) && data.leaveDays > data.workingDays) {
      setError(dom.leaveDays, dom.leaveDaysError, 'Leave Days cannot exceed Working Days.');
      isValid = false;
    }

    // Present + Leave must not exceed Working Days
    // NOTE: This check runs independently of the isValid flag above (not gated by it),
    // so it always fires correctly in BOTH Add mode and Edit mode, even if individual
    // present/leave-vs-working checks already passed.
    if (
      !isNaN(data.workingDays) && data.workingDays > 0 &&
      !isNaN(data.presentDays) && data.presentDays >= 0 &&
      !isNaN(data.leaveDays) && data.leaveDays >= 0 &&
      (data.presentDays + data.leaveDays) > data.workingDays
    ) {
      setError(dom.presentDays, dom.presentDaysError, 'Present + Leave Days exceeds Working Days.');
      setError(dom.leaveDays, dom.leaveDaysError, 'Present + Leave Days exceeds Working Days.');
      isValid = false;
    }

    return isValid;
  }

  /* -------------------- CALCULATION HELPERS -------------------- */
  function calcPercentage(present, working) {
    if (!working || working <= 0) return 0;
    const pct = (present / working) * 100;
    return Math.round(pct * 100) / 100;
  }

  function getStatus(pct) {
    if (pct >= 90) return 'Excellent';
    if (pct >= 75) return 'Good';
    if (pct >= 50) return 'Average';
    return 'Poor';
  }

  function badgeClassFor(status) {
    switch (status) {
      case 'Excellent': return 'badge-excellent';
      case 'Good': return 'badge-good';
      case 'Average': return 'badge-average';
      default: return 'badge-poor';
    }
  }

  /* -------------------- FORM HANDLING -------------------- */
  function readFormData() {
    return {
      empId: dom.empId.value.trim(),
      empName: dom.empName.value.trim(),
      empDept: dom.empDept.value,
      workingDaysRaw: dom.workingDays.value.trim(),
      presentDaysRaw: dom.presentDays.value.trim(),
      leaveDaysRaw: dom.leaveDays.value.trim(),
      workingDays: parseFloat(dom.workingDays.value),
      presentDays: parseFloat(dom.presentDays.value),
      leaveDays: parseFloat(dom.leaveDays.value)
    };
  }

  function handleFormSubmit(e) {
    e.preventDefault();
    const data = readFormData();

    if (!validateForm(data)) {
      showToast('Please fix the highlighted errors.', true);
      return;
    }

    const percentage = calcPercentage(data.presentDays, data.workingDays);
    const status = getStatus(percentage);

    const record = {
      empId: data.empId,
      empName: data.empName,
      empDept: data.empDept,
      workingDays: data.workingDays,
      presentDays: data.presentDays,
      leaveDays: data.leaveDays,
      percentage: percentage,
      status: status
    };

    if (editingId !== null) {
      // UPDATE existing record
      const idx = employees.findIndex(emp => emp.empId === editingId);
      if (idx !== -1) {
        employees[idx] = record;
        showToast('Employee record updated successfully.');
      }
      exitEditMode();
    } else {
      // ADD new record
      employees.push(record);
      showToast('Employee added successfully.');
    }

    resetForm();
    renderTable();
    updateSummary();
  }

  function resetForm() {
    dom.form.reset();
    clearErrors();
    exitEditMode();
  }

  function exitEditMode() {
    editingId = null;
    dom.editIndex.value = '';
    dom.addBtn.textContent = 'Add Employee';
    dom.formHeading.textContent = 'Add Employee Attendance';
    dom.empId.readOnly = false;
  }

  function enterEditMode(empId) {
    const emp = employees.find(e => e.empId === empId);
    if (!emp) return;

    editingId = empId;
    dom.editIndex.value = empId;

    dom.empId.value = emp.empId;
    dom.empName.value = emp.empName;
    dom.empDept.value = emp.empDept;
    dom.workingDays.value = emp.workingDays;
    dom.presentDays.value = emp.presentDays;
    dom.leaveDays.value = emp.leaveDays;

    dom.empId.readOnly = true; // prevent ID change mid-edit to keep integrity simple
    dom.addBtn.textContent = 'Update Employee';
    dom.formHeading.textContent = 'Update Employee Attendance';

    clearErrors();
    dom.empId.scrollIntoView({ behavior: 'smooth', block: 'center' });
    dom.empName.focus();
  }

  /* -------------------- DELETE -------------------- */
  function requestDelete(empId) {
    pendingDeleteId = empId;
    dom.modalOverlay.classList.add('active');
  }

  function closeModal() {
    pendingDeleteId = null;
    dom.modalOverlay.classList.remove('active');
  }

  function confirmDelete() {
    if (pendingDeleteId === null) return;
    employees = employees.filter(emp => emp.empId !== pendingDeleteId);

    // If the deleted record was being edited, exit edit mode
    if (editingId === pendingDeleteId) {
      resetForm();
    }

    showToast('Employee record deleted.');
    closeModal();
    renderTable();
    updateSummary();
  }

  /* -------------------- SEARCH / FILTER -------------------- */
  function getFilteredEmployees() {
    const searchTerm = dom.searchInput.value.trim().toLowerCase();
    const statusValue = dom.statusFilter.value;

    return employees.filter(emp => {
      const matchesSearch =
        searchTerm === '' ||
        emp.empId.toLowerCase().includes(searchTerm) ||
        emp.empName.toLowerCase().includes(searchTerm);

      const matchesStatus = statusValue === 'All' || emp.status === statusValue;

      return matchesSearch && matchesStatus;
    });
  }

  /* -------------------- RENDER TABLE -------------------- */
  function renderTable() {
    const visible = getFilteredEmployees();
    dom.tableBody.innerHTML = '';

    if (visible.length === 0) {
      dom.emptyState.style.display = 'block';
    } else {
      dom.emptyState.style.display = 'none';
    }

    const fragment = document.createDocumentFragment();

    visible.forEach((emp, index) => {
      const tr = document.createElement('tr');

      tr.innerHTML = `
        <td>${index + 1}</td>
        <td>${escapeHtml(emp.empId)}</td>
        <td>${escapeHtml(emp.empName)}</td>
        <td>${escapeHtml(emp.empDept)}</td>
        <td>${emp.workingDays}</td>
        <td>${emp.presentDays}</td>
        <td>${emp.leaveDays}</td>
        <td>${emp.percentage.toFixed(2)}%</td>
        <td><span class="badge ${badgeClassFor(emp.status)}">${emp.status}</span></td>
        <td>
          <div class="actions-cell">
            <button type="button" class="btn-icon btn-edit" data-action="edit" data-id="${escapeHtml(emp.empId)}" title="Edit">✏️</button>
            <button type="button" class="btn-icon btn-delete" data-action="delete" data-id="${escapeHtml(emp.empId)}" title="Delete">🗑️</button>
          </div>
        </td>
      `;

      fragment.appendChild(tr);
    });

    dom.tableBody.appendChild(fragment);
  }

  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = String(str);
    return div.innerHTML;
  }

  /* -------------------- EVENT DELEGATION FOR TABLE ACTIONS -------------------- */
  function handleTableClick(e) {
    const btn = e.target.closest('button[data-action]');
    if (!btn) return;

    const action = btn.getAttribute('data-action');
    const empId = btn.getAttribute('data-id');

    if (action === 'edit') {
      enterEditMode(empId);
    } else if (action === 'delete') {
      requestDelete(empId);
    }
  }

  /* -------------------- SUMMARY CARDS -------------------- */
  function updateSummary() {
    const total = employees.length;
    dom.totalEmployees.textContent = total;

    if (total === 0) {
      dom.avgAttendance.textContent = '0%';
      dom.excellentCount.textContent = '0';
      dom.poorCount.textContent = '0';
      return;
    }

    const sumPct = employees.reduce((sum, emp) => sum + emp.percentage, 0);
    const avgPct = Math.round((sumPct / total) * 100) / 100;
    dom.avgAttendance.textContent = `${avgPct.toFixed(2)}%`;

    const excellentCount = employees.filter(emp => emp.status === 'Excellent').length;
    const poorCount = employees.filter(emp => emp.status === 'Poor').length;

    dom.excellentCount.textContent = excellentCount;
    dom.poorCount.textContent = poorCount;
  }

  /* -------------------- CSV EXPORT -------------------- */
  function exportToCsv() {
    const rows = getFilteredEmployees();

    if (rows.length === 0) {
      showToast('No data available to export.', true);
      return;
    }

    const headers = ['#', 'Employee ID', 'Employee Name', 'Department', 'Working Days', 'Present Days', 'Leave Days', 'Attendance %', 'Status'];
    const csvLines = [headers.join(',')];

    rows.forEach((emp, index) => {
      const line = [
        index + 1,
        csvSafe(emp.empId),
        csvSafe(emp.empName),
        csvSafe(emp.empDept),
        emp.workingDays,
        emp.presentDays,
        emp.leaveDays,
        emp.percentage.toFixed(2),
        emp.status
      ].join(',');
      csvLines.push(line);
    });

    const csvContent = csvLines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    const timestamp = new Date().toISOString().slice(0, 10);
    link.download = `attendance_report_${timestamp}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast('CSV exported successfully.');
  }

  function csvSafe(value) {
    const str = String(value);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  /* -------------------- EVENT BINDING (once) -------------------- */
  function bindEvents() {
    dom.form.addEventListener('submit', handleFormSubmit);
    dom.resetBtn.addEventListener('click', resetForm);

    dom.searchInput.addEventListener('input', renderTable);
    dom.statusFilter.addEventListener('change', renderTable);
    dom.exportBtn.addEventListener('click', exportToCsv);

    dom.tableBody.addEventListener('click', handleTableClick);

    dom.confirmDeleteBtn.addEventListener('click', confirmDelete);
    dom.cancelDeleteBtn.addEventListener('click', closeModal);
    dom.modalOverlay.addEventListener('click', (e) => {
      if (e.target === dom.modalOverlay) closeModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && dom.modalOverlay.classList.contains('active')) {
        closeModal();
      }
    });
  }

  /* -------------------- INIT -------------------- */
  function init() {
    cacheDom();
    bindEvents();
    startClock();
    renderTable();
    updateSummary();
  }

  return { init };

})();

document.addEventListener('DOMContentLoaded', AttendanceApp.init);