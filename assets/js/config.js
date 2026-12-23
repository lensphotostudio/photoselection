if (window.tailwind) {
    tailwind.config = {
        theme: {
            extend: {
                colors: {
                    brand: {
                        50: '#eff6ff',
                        100: '#dbeafe',
                        200: '#bfdbfe',
                        300: '#93c5fd',
                        400: '#60a5fa',
                        500: '#3b82f6',
                        600: '#2563eb',
                        700: '#1d4ed8',
                        800: '#1e40af',
                        900: '#1e3a8a',
                    },
                    surface: '#f4f7fb'
                }
            }
        }
    };
}

const DEFAULT_TUNNEL_URL = 'https://lens1.tail05ef43.ts.net';
const VAULT_HASH_KEY = 'lens_vault_key_sha256';
const VAULT_KEY_PLAIN = '161610Lens.';

let FUNNEL_URL = localStorage.getItem('lens_funnel_url') || DEFAULT_TUNNEL_URL;
const IS_LOCAL_PREVIEW = !window.location.hostname || window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost' || window.location.protocol === 'file:';
let API_BASE = IS_LOCAL_PREVIEW ? 'http://127.0.0.1:8000' : FUNNEL_URL;

let AUTH_TOKEN = sessionStorage.getItem('lens_token') || '';
let AUTH_ROLE = sessionStorage.getItem('lens_role') || '';
let currentLoginMode = 'client';
let currentCustomerId = null;
let isGuestMode = false;
let activeCustomerPhotos = [];
let lightboxIndex = 0;
let notifFilter = 'all';
let calView = 'month';
let clientPhotoFilter = 'all';
let isBackendMaintenance = false;
let vaultUnlocked = false;

const packages = [];
const customers = [];
const notifications = [];
const expenses = [];

function authHeaders(extra = {}) {
    const h = { ...extra };
    if (AUTH_TOKEN) h['Authorization'] = `Bearer ${AUTH_TOKEN}`;
    return h;
}

async function apiFetch(path, options = {}) {
    const res = await fetch(`${API_BASE}${path}`, { ...options, headers: authHeaders(options.headers || {}) });
    if (res.status === 401) {
        sessionStorage.removeItem('lens_token');
        sessionStorage.removeItem('lens_role');
        AUTH_TOKEN = '';
        AUTH_ROLE = '';
    }
    return res;
}

function closeModal(id) { document.getElementById(id)?.classList.add('hidden'); }
function formatMoney(n) { return new Intl.NumberFormat('tr-TR').format(n || 0) + ' ₺'; }
function escapeHtml(s) { return String(s || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m])); }
function copyText(txt, msg) { navigator.clipboard?.writeText(txt); showToast(msg, 'check-circle'); }

let toastTimer;
function showToast(msg, icon = 'check-circle') {
    const t = document.getElementById('toast');
    if (!t) return;
    document.getElementById('toastText').textContent = msg;
    document.getElementById('toastIcon').setAttribute('data-lucide', icon);
    lucide.createIcons();
    t.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 2800);
}