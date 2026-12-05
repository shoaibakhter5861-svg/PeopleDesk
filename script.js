const loginForm = document.getElementById("loginForm");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const togglePassword = document.getElementById("togglePassword");
const message = document.getElementById("message");
const rememberCheckbox = document.getElementById("remember");
const forgotPassword = document.getElementById("forgotPassword");

const DEMO_EMAIL = "admin@peopledesk.com";
const DEMO_PASSWORD = "Admin@123";

togglePassword.addEventListener("click", () => {
  const showingPassword = passwordInput.type === "password";
  passwordInput.type = showingPassword ? "text" : "password";
  togglePassword.textContent = showingPassword ? "Hide" : "Show";
});

function showMessage(text, type) {
  message.textContent = text;
  message.className = `message ${type}`;
}

loginForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const email = emailInput.value.trim().toLowerCase();
  const password = passwordInput.value;

  if (!email || !password) {
    showMessage("Please enter your email and password.", "error");
    return;
  }

  if (email === DEMO_EMAIL && password === DEMO_PASSWORD) {
    if (rememberCheckbox.checked) {
      localStorage.setItem("peopledeskEmail", email);
    } else {
      localStorage.removeItem("peopledeskEmail");
    }

    sessionStorage.setItem("peopledeskLoggedIn", "true");
    showMessage("Login successful. Opening dashboard…", "success");

    window.location.href = "dashboard.html";
  } else {
    showMessage("Invalid email or password. Please try again.", "error");
  }
});

forgotPassword.addEventListener("click", (event) => {
  event.preventDefault();
  showMessage(
    "Password reset will be available after backend integration.",
    "error",
  );
});

window.addEventListener("DOMContentLoaded", () => {
  const savedEmail = localStorage.getItem("peopledeskEmail");

  if (savedEmail) {
    emailInput.value = savedEmail;
    rememberCheckbox.checked = true;
  }
});
