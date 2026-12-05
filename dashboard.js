document.addEventListener("DOMContentLoaded", () => {
  // ==========================================
  // COMMON HELPERS
  // ==========================================

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [
    ...root.querySelectorAll(selector),
  ];

  const uid = () =>
    globalThis.crypto?.randomUUID?.() ||
    `${Date.now()}-${Math.random().toString(16).slice(2)}`;

  const read = (key, fallback = []) => {
    try {
      const value = JSON.parse(
        localStorage.getItem(key) || JSON.stringify(fallback),
      );
      return value && typeof value === "object" ? value : fallback;
    } catch {
      return fallback;
    }
  };

  const save = (key, value) => {
    localStorage.setItem(key, JSON.stringify(value));
  };

  const esc = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (character) => {
      const entities = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      };
      return entities[character];
    });

  function downloadCSV(filename, rows) {
    const csv = rows
      .map((row) =>
        row
          .map((value) => '"' + String(value ?? "").replace(/"/g, '""') + '"')
          .join(","),
      )
      .join("\r\n");

    const blob = new Blob(["\ufeff" + csv], {
      type: "text/csv;charset=utf-8",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;
    link.click();

    URL.revokeObjectURL(url);
  }

  // ==========================================
  // HTML ELEMENTS AND DATA
  // ==========================================

  const employeeBody = $("#employeeTable tbody");
  const recentBody = $("#recentEmployeeTable tbody");
  const leaveBody = $("#leaveTable tbody");

  const employeeForm = $("#employeeForm");
  const employeeModal = $("#employeeModal");
  const leaveForm = $("#leaveForm");

  let employees = read("peopledesk_employees");
  let leaves = read("peopledesk_leaves");
  let attendance = read("peopledesk_attendance");

  let editingEmployeeId = null;

  // ==========================================
  // EMPLOYEE MANAGEMENT
  // ==========================================

  function renderEmployees(filter = "") {
    if (!employeeBody) return;

    const query = filter.trim().toLowerCase();

    const filteredEmployees = employees.filter((employee) =>
      [
        employee.name,
        employee.email,
        employee.department,
        employee.position,
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(query),
      ),
    );

    employeeBody.innerHTML =
      filteredEmployees
        .map((employee) => {
          const status = employee.status || "Active";
          const statusClass = status === "Inactive" ? "inactive" : "";

          return `
            <tr>
              <td>${esc(employee.name)}</td>
              <td>${esc(employee.email)}</td>
              <td>${esc(employee.department)}</td>
              <td>${esc(employee.position)}</td>
              <td>
                <span class="status-badge ${statusClass}">
                  ${esc(status)}
                </span>
              </td>
              <td>
                <div class="employee-actions">
                  <button class="action-btn"
                    data-emp="edit" data-id="${esc(employee.id)}">
                    Edit
                  </button>

                  <button class="action-btn"
                    data-emp="status" data-id="${esc(employee.id)}">
                    ${status === "Inactive" ? "Activate" : "Deactivate"}
                  </button>

                  <button class="action-btn delete-btn"
                    data-emp="delete" data-id="${esc(employee.id)}">
                    Delete
                  </button>
                </div>
              </td>
            </tr>
          `;
        })
        .join("") || `<tr><td colspan="6">No employees found.</td></tr>`;

    if (recentBody) {
      recentBody.innerHTML =
        employees
          .slice(-4)
          .reverse()
          .map(
            (employee) => `
              <tr>
                <td>${esc(employee.name)}</td>
                <td>${esc(employee.department)}</td>
                <td>${esc(employee.position)}</td>
                <td>${esc(employee.status || "Active")}</td>
              </tr>
            `,
          )
          .join("") || `<tr><td colspan="4">No employees added yet.</td></tr>`;
    }

    const totalEmployees = $("#totalEmployees");

    if (totalEmployees) {
      totalEmployees.textContent = employees.length;
    }

    const leaveEmployeeSelect = $("#leaveEmployee");

    if (leaveEmployeeSelect) {
      const selectedValue = leaveEmployeeSelect.value;

      leaveEmployeeSelect.innerHTML =
        '<option value="">Select employee</option>' +
        employees
          .map(
            (employee) => `
              <option value="${esc(employee.id)}">
                ${esc(employee.name)}
              </option>
            `,
          )
          .join("");

      if (employees.some((employee) => employee.id === selectedValue)) {
        leaveEmployeeSelect.value = selectedValue;
      }
    }

    renderAttendance();
  }

  function openEmployeeModal(employee = null) {
    if (!employeeForm || !employeeModal) {
      alert("Employee form ya modal HTML mein nahi mila.");
      return;
    }

    employeeForm.reset();
    editingEmployeeId = employee?.id || null;

    if (employee) {
      $("#employeeName").value = employee.name || "";
      $("#employeeEmail").value = employee.email || "";
      $("#employeeDepartment").value = employee.department || "";
      $("#employeePosition").value = employee.position || "";
    }

    const modalTitle = $("#employeeModalTitle");

    if (modalTitle) {
      modalTitle.textContent = employee ? "Edit Employee" : "Add New Employee";
    }

    employeeModal.classList.add("show");
    employeeModal.style.display = "flex";
  }

  function closeEmployeeModal() {
    if (!employeeModal) return;

    employeeModal.classList.remove("show");
    employeeModal.style.display = "none";

    employeeForm?.reset();
    editingEmployeeId = null;
  }

  window.openEmployeeModal = () => openEmployeeModal();
  window.closeEmployeeModal = closeEmployeeModal;

  // ADD / UPDATE EMPLOYEE

  employeeForm?.addEventListener("submit", (event) => {
    event.preventDefault();

    try {
      const name = $("#employeeName")?.value.trim() || "";
      const email = $("#employeeEmail")?.value.trim().toLowerCase() || "";
      const department = $("#employeeDepartment")?.value || "";
      const position = $("#employeePosition")?.value.trim() || "";

      if (!name || !email || !department || !position) {
        alert("Please fill all employee fields.");
        return;
      }

      const duplicate = employees.some(
        (employee) =>
          String(employee.email || "").toLowerCase() === email &&
          employee.id !== editingEmployeeId,
      );

      if (duplicate) {
        alert("Employee with this email already exists.");
        return;
      }

      const wasEditing = Boolean(editingEmployeeId);

      if (wasEditing) {
        employees = employees.map((employee) =>
          employee.id === editingEmployeeId
            ? {
                ...employee,
                name,
                email,
                department,
                position,
              }
            : employee,
        );
      } else {
        employees.push({
          id: uid(),
          name,
          email,
          department,
          position,
          status: "Active",
          createdAt: new Date().toISOString(),
        });
      }

      save("peopledesk_employees", employees);

      closeEmployeeModal();
      renderEmployees($("#employeeSearch")?.value || "");

      alert(
        wasEditing
          ? "Employee updated successfully!"
          : "Employee added successfully!",
      );
    } catch (error) {
      console.error("Employee save error:", error);
      alert("Employee save nahi hua. Browser Console check karo.");
    }
  });

  // EMPLOYEE TABLE ACTIONS

  employeeBody?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-emp]");
    if (!button) return;

    const employee = employees.find((item) => item.id === button.dataset.id);

    if (!employee) return;

    if (button.dataset.emp === "edit") {
      openEmployeeModal(employee);
    }

    if (button.dataset.emp === "status") {
      employee.status = employee.status === "Inactive" ? "Active" : "Inactive";

      save("peopledesk_employees", employees);
      renderEmployees($("#employeeSearch")?.value || "");
    }

    if (button.dataset.emp === "delete") {
      if (!confirm(`Delete ${employee.name}?`)) return;

      employees = employees.filter((item) => item.id !== employee.id);

      save("peopledesk_employees", employees);
      renderEmployees($("#employeeSearch")?.value || "");
    }
  });

  // EMPLOYEE SEARCH

  $("#employeeSearch")?.addEventListener("input", (event) => {
    renderEmployees(event.target.value);
  });

  // EMPLOYEE CSV EXPORT

  const employeeTools = $(".search-box");

  if (employeeTools && !$("#exportEmployees")) {
    const exportButton = document.createElement("button");

    exportButton.id = "exportEmployees";
    exportButton.type = "button";
    exportButton.className = "primary-btn";
    exportButton.textContent = "Export CSV";
    exportButton.style.marginLeft = "10px";

    employeeTools.appendChild(exportButton);

    exportButton.addEventListener("click", () => {
      if (!employees.length) {
        alert("No employees available to export.");
        return;
      }

      const rows = [
        ["Name", "Email", "Department", "Position", "Status"],
        ...employees.map((employee) => [
          employee.name,
          employee.email,
          employee.department,
          employee.position,
          employee.status || "Active",
        ]),
      ];

      downloadCSV("peopledesk-employees.csv", rows);
    });
  }

  employeeModal?.addEventListener("click", (event) => {
    if (event.target === employeeModal) {
      closeEmployeeModal();
    }
  });

  // ==========================================
  // LEAVE REQUEST MANAGEMENT
  // ==========================================

  let leaveFilterStatus = "All";
  let leaveSearchText = "";

  function renderLeaves() {
    const visibleLeaves = leaves.filter((leave) => {
      const matchesStatus =
        leaveFilterStatus === "All" || leave.status === leaveFilterStatus;

      const matchesSearch = [
        leave.employeeName,
        leave.type,
        leave.reason,
        leave.status,
        leave.startDate,
        leave.endDate,
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(leaveSearchText),
      );

      return matchesStatus && matchesSearch;
    });

    if (leaveBody) {
      leaveBody.innerHTML =
        visibleLeaves
          .map(
            (leave) => `
              <tr>
                <td>${esc(leave.employeeName)}</td>
                <td>${esc(leave.type)}</td>
                <td>${esc(leave.startDate)} – ${esc(leave.endDate)}</td>
                <td>${esc(leave.reason)}</td>
                <td>
                  <span class="leave-status ${esc(
                    (leave.status || "").toLowerCase(),
                  )}">
                    ${esc(leave.status)}
                  </span>
                </td>
                <td>
                  <div class="employee-actions">
                    ${
                      leave.status === "Pending"
                        ? `
                          <button class="action-btn approve-btn"
                            data-leave="Approved" data-id="${esc(leave.id)}">
                            Approve
                          </button>

                          <button class="action-btn delete-btn"
                            data-leave="Rejected" data-id="${esc(leave.id)}">
                            Reject
                          </button>
                        `
                        : ""
                    }

                    <button class="action-btn delete-btn"
                      data-leave="Delete" data-id="${esc(leave.id)}">
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            `,
          )
          .join("") ||
        `<tr><td colspan="6">No matching leave requests found.</td></tr>`;
    }

    const pendingCount = leaves.filter(
      (leave) => leave.status === "Pending",
    ).length;

    const pendingElement = $("#pendingRequests");

    if (pendingElement) {
      pendingElement.textContent = pendingCount;
    }

    const today = new Date().toISOString().slice(0, 10);

    const employeesOnLeave = new Set(
      leaves
        .filter(
          (leave) =>
            leave.status === "Approved" &&
            leave.startDate <= today &&
            leave.endDate >= today,
        )
        .map((leave) => leave.employeeId),
    ).size;

    $$(".stat-card").forEach((card) => {
      if (card.textContent.toLowerCase().includes("on leave")) {
        const value = $("h2, h3, .stat-number, strong", card);

        if (value) {
          value.textContent = employeesOnLeave;
        }
      }
    });

    const leaveSummary = $("#leaveSummary");

    if (leaveSummary) {
      leaveSummary.innerHTML = leaves.length
        ? leaves
            .slice(-3)
            .reverse()
            .map(
              (leave) => `
                <div class="leave-item">
                  <strong>
                    ${esc(leave.employeeName)} · ${esc(leave.type)}
                  </strong>
                  <small>
                    ${esc(leave.startDate)} to ${esc(leave.endDate)}
                    · ${esc(leave.status)}
                  </small>
                </div>
              `,
            )
            .join("")
        : '<p class="empty-state">No leave requests yet.</p>';
    }
  }

  // LEAVE SEARCH AND FILTER

  const leaveSection = $("#leaves");

  if (leaveSection && leaveBody && !$("#leaveSearch")) {
    const leaveTools = document.createElement("div");

    leaveTools.className = "search-box";

    leaveTools.innerHTML = `
      <input
        id="leaveSearch"
        type="search"
        placeholder="Search leave requests..."
        aria-label="Search leave requests"
      >

      <select id="leaveStatusFilter" aria-label="Filter by status">
        <option>All</option>
        <option>Pending</option>
        <option>Approved</option>
        <option>Rejected</option>
      </select>

      <button id="exportLeaves" class="primary-btn" type="button">
        Export CSV
      </button>
    `;

    leaveBody.closest(".table-container")?.before(leaveTools);
  }

  $("#leaveSearch")?.addEventListener("input", (event) => {
    leaveSearchText = event.target.value.trim().toLowerCase();
    renderLeaves();
  });

  $("#leaveStatusFilter")?.addEventListener("change", (event) => {
    leaveFilterStatus = event.target.value;
    renderLeaves();
  });

  // LEAVE CSV EXPORT

  $("#exportLeaves")?.addEventListener("click", () => {
    if (!leaves.length) {
      alert("No leave requests available to export.");
      return;
    }

    const rows = [
      ["Employee", "Type", "Start date", "End date", "Reason", "Status"],
      ...leaves.map((leave) => [
        leave.employeeName,
        leave.type,
        leave.startDate,
        leave.endDate,
        leave.reason,
        leave.status,
      ]),
    ];

    downloadCSV("peopledesk-leave-requests.csv", rows);
  });

  // SUBMIT LEAVE REQUEST

  leaveForm?.addEventListener("submit", (event) => {
    event.preventDefault();

    const employee = employees.find(
      (item) => item.id === $("#leaveEmployee")?.value,
    );

    if (!employee) {
      alert("Pehle employee add karo, phir leave form mein select karo.");
      return;
    }

    const startDate = $("#leaveStart")?.value;
    const endDate = $("#leaveEnd")?.value;
    const type = $("#leaveType")?.value;
    const reason = $("#leaveReason")?.value.trim();

    if (!startDate || !endDate || !type || !reason) {
      alert("Please fill all leave request fields.");
      return;
    }

    if (endDate < startDate) {
      alert("End date must be on or after start date.");
      return;
    }

    const overlaps = leaves.some(
      (leave) =>
        leave.employeeId === employee.id &&
        ["Pending", "Approved"].includes(leave.status) &&
        startDate <= leave.endDate &&
        endDate >= leave.startDate,
    );

    if (overlaps) {
      alert(
        "This employee already has a pending or approved request for these dates.",
      );
      return;
    }

    leaves.push({
      id: uid(),
      employeeName: employee.name,
      employeeId: employee.id,
      type,
      startDate,
      endDate,
      reason,
      status: "Pending",
      createdAt: new Date().toISOString(),
    });

    save("peopledesk_leaves", leaves);

    leaveForm.reset();
    renderLeaves();

    alert("Leave request submitted successfully!");
  });

  // APPROVE / REJECT / DELETE LEAVE

  leaveBody?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-leave]");
    if (!button) return;

    const leave = leaves.find((item) => item.id === button.dataset.id);

    if (!leave) return;

    if (button.dataset.leave === "Delete") {
      if (!confirm(`Delete leave request of ${leave.employeeName}?`)) {
        return;
      }

      leaves = leaves.filter((item) => item.id !== leave.id);
    } else {
      leave.status = button.dataset.leave;
    }

    save("peopledesk_leaves", leaves);
    renderLeaves();
  });

  // ==========================================
  // ATTENDANCE MANAGEMENT
  // ==========================================

  const attendanceSection = $("#attendance");
  const today = new Date().toISOString().slice(0, 10);

  if (attendanceSection) {
    attendanceSection.innerHTML = `
      <div class="panel-header">
        <div>
          <h3>Attendance Management</h3>
          <p>Mark and review employee attendance.</p>
        </div>

        <label>
          Date
          <input id="attendanceDate" type="date" value="${today}">
        </label>
      </div>

      <div class="stats-grid"
        style="grid-template-columns:repeat(3,minmax(0,1fr));margin:16px 0">

        <div class="stat-card">
          <p>Present</p>
          <h2 id="attendancePresent">0</h2>
        </div>

        <div class="stat-card">
          <p>Absent</p>
          <h2 id="attendanceAbsent">0</h2>
        </div>

        <div class="stat-card">
          <p>Not Marked</p>
          <h2 id="attendanceUnmarked">0</h2>
        </div>
      </div>

      <div class="search-box">
        <input
          id="attendanceSearch"
          type="search"
          placeholder="Search employees..."
        >

        <button id="exportAttendance" class="primary-btn" type="button">
          Export CSV
        </button>
      </div>

      <div class="table-container">
        <table id="attendanceTable">
          <thead>
            <tr>
              <th>Employee</th>
              <th>Department</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody></tbody>
        </table>
      </div>
    `;
  }

  const attendanceDate = $("#attendanceDate");

  function renderAttendance() {
    const attendanceBody = $("#attendanceTable tbody");

    if (!attendanceBody) return;

    const selectedDate = attendanceDate?.value || today;

    const query = $("#attendanceSearch")?.value.trim().toLowerCase() || "";

    const dailyRecords = employees.map((employee) => ({
      employee,
      record: attendance.find(
        (item) => item.employeeId === employee.id && item.date === selectedDate,
      ),
    }));

    const countStatus = (status) =>
      dailyRecords.filter((item) => item.record?.status === status).length;

    const presentCount = $("#attendancePresent");
    const absentCount = $("#attendanceAbsent");
    const unmarkedCount = $("#attendanceUnmarked");

    if (presentCount) {
      presentCount.textContent = countStatus("Present");
    }

    if (absentCount) {
      absentCount.textContent = countStatus("Absent");
    }

    if (unmarkedCount) {
      unmarkedCount.textContent =
        employees.length - countStatus("Present") - countStatus("Absent");
    }

    const presentToday = employees.filter((employee) =>
      attendance.some(
        (item) =>
          item.employeeId === employee.id &&
          item.date === today &&
          item.status === "Present",
      ),
    ).length;

    $$(".stat-card").forEach((card) => {
      if (card.textContent.toLowerCase().includes("present today")) {
        const value = $("h2, h3, .stat-number, strong", card);

        if (value) {
          value.textContent = presentToday;
        }
      }
    });

    const visibleRecords = dailyRecords.filter(({ employee }) =>
      [
        employee.name,
        employee.email,
        employee.department,
        employee.position,
      ].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(query),
      ),
    );

    attendanceBody.innerHTML =
      visibleRecords
        .map(
          ({ employee, record }) => `
            <tr>
              <td>${esc(employee.name)}</td>
              <td>${esc(employee.department)}</td>
              <td>${esc(record?.status || "Not marked")}</td>
              <td>
                <div class="employee-actions">
                  <button class="action-btn approve-btn"
                    data-att="Present" data-id="${esc(employee.id)}">
                    Present
                  </button>

                  <button class="action-btn delete-btn"
                    data-att="Absent" data-id="${esc(employee.id)}">
                    Absent
                  </button>

                  ${
                    record
                      ? `
                        <button class="action-btn"
                          data-att="Clear" data-id="${esc(employee.id)}">
                          Clear
                        </button>
                      `
                      : ""
                  }
                </div>
              </td>
            </tr>
          `,
        )
        .join("") || `<tr><td colspan="4">No employees found.</td></tr>`;
  }

  attendanceDate?.addEventListener("change", renderAttendance);

  $("#attendanceSearch")?.addEventListener("input", renderAttendance);

  attendanceSection?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-att]");
    if (!button) return;

    const selectedDate = attendanceDate?.value || today;

    attendance = attendance.filter(
      (item) =>
        !(item.employeeId === button.dataset.id && item.date === selectedDate),
    );

    if (button.dataset.att !== "Clear") {
      attendance.push({
        employeeId: button.dataset.id,
        date: selectedDate,
        status: button.dataset.att,
        updatedAt: new Date().toISOString(),
      });
    }

    save("peopledesk_attendance", attendance);
    renderAttendance();
  });

  // ATTENDANCE CSV EXPORT

  $("#exportAttendance")?.addEventListener("click", () => {
    const selectedDate = attendanceDate?.value || today;

    if (!employees.length) {
      alert("Pehle employees add karo.");
      return;
    }

    const rows = [
      ["Date", "Employee", "Email", "Department", "Status"],
      ...employees.map((employee) => [
        selectedDate,
        employee.name,
        employee.email,
        employee.department,
        attendance.find(
          (item) =>
            item.employeeId === employee.id && item.date === selectedDate,
        )?.status || "Not marked",
      ]),
    ];

    downloadCSV(`attendance-${selectedDate}.csv`, rows);
  });

  // ==========================================
  // NAVIGATION
  // ==========================================

  $$(".nav-link").forEach((link) => {
    link.addEventListener("click", () => {
      $$(".nav-link").forEach((item) => {
        item.classList.remove("active");
      });

      link.classList.add("active");
    });
  });

  // ==========================================
  // PROFILE SETTINGS
  // ==========================================

  function applyProfile() {
    const profile = read("peopledeskProfile", {});

    const name =
      profile.name ||
      localStorage.getItem("peopledeskAdminName") ||
      "Admin User";

    const role = profile.role || "Administrator";

    const profileName = $(".profile strong");
    const profileRole = $(".profile small");
    const avatar = $(".avatar");
    const adminName = $(".admin-name");

    if (profileName) profileName.textContent = name;
    if (profileRole) profileRole.textContent = role;

    if (avatar) {
      avatar.textContent = name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0]?.toUpperCase() || "")
        .join("");
    }

    if (adminName) {
      adminName.textContent = name;
    }
  }

  // ==========================================
  // SYSTEM PREFERENCES
  // ==========================================

  function applyPreferences() {
    const preferences = read("peopledeskPreferences", {});

    document.body.classList.toggle("dark-mode", !!preferences.darkMode);

    document.body.classList.toggle("compact-mode", !!preferences.compactMode);
  }

  // ==========================================
  // LOGOUT
  // ==========================================

  function endSession() {
    sessionStorage.removeItem("peopledeskLoggedIn");
    location.href = "index.html";
  }

  $("#logoutButton")?.addEventListener("click", endSession);

  // ==========================================
  // CHANGE PASSWORD
  // ==========================================

  const DEFAULT_ADMIN_PASSWORD = "Admin@123";
  const ADMIN_PASSWORD_KEY = "peopledeskAdminPassword";

  // Create password modal if it is not already in HTML.

  if (!$("#passwordModal")) {
    const passwordModalHTML = `
      <div class="modal" id="passwordModal">
        <div class="modal-content">
          <div class="modal-header">
            <h3>Change Password</h3>
            <button type="button" id="closePasswordModal"
              aria-label="Close">×</button>
          </div>

          <form id="passwordForm">
            <label for="currentPassword">Current Password</label>

            <div class="password-field">
              <input type="password" id="currentPassword"
                placeholder="Enter current password" required>
              <button type="button" class="password-toggle"
                data-target="currentPassword">Show</button>
            </div>

            <label for="newPassword">New Password</label>

            <div class="password-field">
              <input type="password" id="newPassword"
                placeholder="Enter new password"
                minlength="8" required>
              <button type="button" class="password-toggle"
                data-target="newPassword">Show</button>
            </div>

            <label for="confirmPassword">Confirm New Password</label>

            <div class="password-field">
              <input type="password" id="confirmPassword"
                placeholder="Confirm new password"
                minlength="8" required>
              <button type="button" class="password-toggle"
                data-target="confirmPassword">Show</button>
            </div>

            <p id="passwordMessage" class="password-message"
              role="status" aria-live="polite"></p>

            <div class="modal-actions">
              <button type="button" class="cancel-btn"
                id="cancelPasswordModal">Cancel</button>

              <button type="submit" class="primary-btn">
                Change Password
              </button>
            </div>
          </form>
        </div>
      </div>
    `;

    document.body.insertAdjacentHTML("beforeend", passwordModalHTML);
  }

  const passwordModal = $("#passwordModal");
  const passwordForm = $("#passwordForm");
  const passwordMessage = $("#passwordMessage");

  function getAdminPassword() {
    return localStorage.getItem(ADMIN_PASSWORD_KEY) || DEFAULT_ADMIN_PASSWORD;
  }

  function openPasswordModal() {
    if (!passwordModal || !passwordForm) {
      alert("Password modal could not be created.");
      return;
    }

    passwordForm.reset();

    if (passwordMessage) {
      passwordMessage.textContent = "";
      passwordMessage.className = "password-message";
    }

    $$(".password-toggle", passwordModal).forEach((button) => {
      button.textContent = "Show";
    });

    passwordModal.classList.add("show");
    passwordModal.style.display = "flex";
  }

  function closePasswordModal() {
    if (!passwordModal) return;

    passwordModal.classList.remove("show");
    passwordModal.style.display = "none";

    passwordForm?.reset();

    if (passwordMessage) {
      passwordMessage.textContent = "";
      passwordMessage.className = "password-message";
    }
  }

  function showPasswordMessage(message, type) {
    if (!passwordMessage) return;

    passwordMessage.textContent = message;
    passwordMessage.className = `password-message ${type}`;
  }

  // Open and close password modal

  $("#closePasswordModal")?.addEventListener("click", closePasswordModal);

  $("#cancelPasswordModal")?.addEventListener("click", closePasswordModal);

  passwordModal?.addEventListener("click", (event) => {
    if (event.target === passwordModal) {
      closePasswordModal();
    }
  });

  // Show / Hide password

  passwordModal?.addEventListener("click", (event) => {
    const button = event.target.closest(".password-toggle");

    if (!button) return;

    const input = $("#" + button.dataset.target);

    if (!input) return;

    const isHidden = input.type === "password";

    input.type = isHidden ? "text" : "password";
    button.textContent = isHidden ? "Hide" : "Show";
  });

  // Submit password change

  passwordForm?.addEventListener("submit", (event) => {
    event.preventDefault();

    const currentPassword = $("#currentPassword").value;
    const newPassword = $("#newPassword").value;
    const confirmPassword = $("#confirmPassword").value;

    const savedPassword = getAdminPassword();

    if (currentPassword !== savedPassword) {
      showPasswordMessage("Current password is incorrect.", "error");
      return;
    }

    if (newPassword.length < 8) {
      showPasswordMessage(
        "New password must contain at least 8 characters.",
        "error",
      );
      return;
    }

    if (newPassword === currentPassword) {
      showPasswordMessage(
        "New password must be different from current password.",
        "error",
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      showPasswordMessage(
        "New password and confirm password do not match.",
        "error",
      );
      return;
    }

    localStorage.setItem(ADMIN_PASSWORD_KEY, newPassword);

    showPasswordMessage(
      "Password changed successfully! Your new password is active.",
      "success",
    );

    passwordForm.reset();

    $$(".password-toggle", passwordModal).forEach((button) => {
      button.textContent = "Show";
    });

    setTimeout(() => {
      closePasswordModal();

      alert(
        "Password updated. Please use your new password next time you log in.",
      );
    }, 1200);
  });

  // ==========================================
  // SETTINGS ACTIONS
  // ==========================================

  $$(".settings-item").forEach((item) => {
    item.tabIndex = 0;
    item.setAttribute("role", "button");
    item.style.cursor = "pointer";

    const activate = () => {
      const title = $("strong", item)?.textContent || "Settings";

      // PROFILE SETTINGS

      if (title.includes("Profile")) {
        const oldProfile = read("peopledeskProfile", {});

        const name = prompt(
          "Administrator name:",
          oldProfile.name || "Admin User",
        );

        if (name === null) return;

        if (!name.trim()) {
          alert("Name cannot be empty.");
          return;
        }

        const email = prompt("Administrator email:", oldProfile.email || "");

        if (email === null) return;

        const role = prompt("Role:", oldProfile.role || "Administrator");

        if (role === null) return;

        const profile = {
          name: name.trim(),
          email: email.trim(),
          role: role.trim() || "Administrator",
        };

        save("peopledeskProfile", profile);

        localStorage.setItem("peopledeskAdminName", profile.name);

        applyProfile();

        alert("Profile saved successfully.");

        // SYSTEM SETTINGS
      } else if (title.includes("System")) {
        const preferences = read("peopledeskPreferences", {});

        if (
          confirm(
            `Dark theme is ${preferences.darkMode ? "ON" : "OFF"}. Toggle it?`,
          )
        ) {
          preferences.darkMode = !preferences.darkMode;
        }

        if (
          confirm(
            `Compact layout is ${
              preferences.compactMode ? "ON" : "OFF"
            }. Toggle it?`,
          )
        ) {
          preferences.compactMode = !preferences.compactMode;
        }

        if (
          confirm(
            `Notifications are ${
              preferences.notifications === false ? "OFF" : "ON"
            }. Toggle them?`,
          )
        ) {
          preferences.notifications = preferences.notifications === false;
        }

        save("peopledeskPreferences", preferences);

        applyPreferences();

        alert("System preferences saved.");

        // SECURITY SETTINGS
      } else if (title.includes("Security")) {
        openPasswordModal();
      }
    };

    item.addEventListener("click", activate);

    item.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        activate();
      }
    });
  });

  // ==========================================
  // DARK MODE AND COMPACT MODE STYLES
  // ==========================================

  const settingsStyle = document.createElement("style");

  settingsStyle.textContent = `
    body.dark-mode {
      background: #0f172a;
      color: #e2e8f0;
    }

    body.dark-mode .panel,
    body.dark-mode .stat-card,
    body.dark-mode .modal-content {
      background: #1e293b;
      color: #e2e8f0;
      border-color: #334155;
    }

    body.dark-mode input,
    body.dark-mode select {
      background: #0f172a;
      color: #e2e8f0;
      border-color: #475569;
    }

    body.dark-mode td,
    body.dark-mode th {
      border-color: #334155;
    }

    body.dark-mode .panel-header p,
    body.dark-mode .section-note {
      color: #cbd5e1;
    }

    body.compact-mode .panel,
    body.compact-mode .stat-card {
      padding: 12px;
    }

    body.compact-mode td,
    body.compact-mode th {
      padding: 7px 8px;
    }

    body.compact-mode .secondary-section {
      margin-top: 14px;
    }

    /* CHANGE PASSWORD MODAL */

    #passwordForm label {
      display: block;
      font-size: 13px;
      font-weight: 600;
      margin: 16px 0 8px;
      color: #344054;
    }

    .password-field {
      position: relative;
    }

    .password-field input {
      width: 100%;
      box-sizing: border-box;
      padding: 12px 65px 12px 14px;
      border: 1px solid var(--border, #ddd);
      border-radius: 8px;
      outline: none;
      font-size: 13px;
      background: white;
    }

    .password-toggle {
      position: absolute;
      right: 12px;
      top: 50%;
      transform: translateY(-50%);
      border: none;
      background: transparent;
      color: var(--primary, #4f46e5);
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }

    .password-message {
      display: none;
      margin-top: 15px;
      padding: 11px;
      border-radius: 8px;
      font-size: 12px;
    }

    .password-message.success {
      display: block;
      background: #dcfce7;
      color: #15803d;
    }

    .password-message.error {
      display: block;
      background: #fee2e2;
      color: #b91c1c;
    }
  `;

  document.head.appendChild(settingsStyle);

  // ==========================================
  // NOTIFICATIONS
  // ==========================================

  $(".notification")?.addEventListener("click", () => {
    const preferences = read("peopledeskPreferences", {});

    if (preferences.notifications === false) {
      alert("Notifications are disabled in System Settings.");
    } else {
      const pending = leaves.filter(
        (leave) => leave.status === "Pending",
      ).length;

      alert(`${pending} leave request(s) pending.`);
    }
  });

  // ==========================================
  // INITIALIZE DASHBOARD
  // ==========================================

  applyPreferences();
  applyProfile();
  renderEmployees();
  renderLeaves();
  renderAttendance();

  console.log("PeopleDesk dashboard.js loaded successfully.");
});
