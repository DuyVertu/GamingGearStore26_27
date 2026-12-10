import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  Mail,
  Lock,
  User,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useStore } from '../store/useStore';

const AuthPage = ({ onSuccess }) => {
  const navigate = useNavigate();
  const { user, login, register, logout } = useStore();
  const [tab, setTab] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    setError('');
    setNotice('');
    setSubmitting(true);

    try {
      const email = form.email.trim();
      const password = form.password;
      const result =
        tab === 'login'
          ? await login(email, password)
          : await register({
              name: form.name.trim(),
              email,
              password,
            });

      setNotice(
        result?.message ||
          (tab === 'login' ? 'Đăng nhập thành công' : 'Đăng ký tài khoản thành công')
      );

      if (onSuccess) {
        onSuccess(result?.user);
      } else {
        navigate(result?.user?.role === 'Owner' ? '/admin' : '/', { replace: true });
      }
    } catch (err) {
      setError(err?.message || 'Đã xảy ra lỗi, vui lòng thử lại');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f8fafc] py-10 px-4">
      <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-6 pb-4 border-b border-slate-100">
          <div className="flex items-center justify-between mb-4">
            <div>
              <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-600 text-xs font-bold uppercase">
                GEARVN Account
              </span>
              <h1 className="text-xl font-extrabold text-slate-900 mt-1">
                {tab === 'login' ? 'Đăng nhập tài khoản' : 'Đăng ký thành viên'}
              </h1>
            </div>
            <ShieldCheck className="w-8 h-8 text-rose-600" />
          </div>

          <div className="grid grid-cols-2 p-1 bg-[#f8fafc] border border-slate-200 rounded-lg">
            {[
              { id: 'login', label: 'Đăng nhập' },
              { id: 'register', label: 'Đăng ký' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setTab(t.id);
                  setNotice('');
                  setError('');
                }}
                className={`py-2 text-xs font-bold rounded-md transition-all duration-200 ${
                  tab === t.id ? 'bg-rose-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {tab === 'register' && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Họ và tên</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nhập họ tên của bạn" className="w-full pl-9 pr-3 py-2 text-sm bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600 transition-all duration-200" />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="email@example.com" className="w-full pl-9 pr-3 py-2 text-sm bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600 transition-all duration-200" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Mật khẩu</label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input type="password" required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Nhập mật khẩu" className="w-full pl-9 pr-3 py-2 text-sm bg-[#f8fafc] border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-rose-600 transition-all duration-200" />
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-600 flex items-center gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-[#16a34a] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-2.5 px-4 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:bg-rose-400 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-all duration-200"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Đang xử lý...</span>
              </>
            ) : (
              <>
                <span>{tab === 'login' ? 'Đăng nhập' : 'Đăng ký'}</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          {user && (
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <span>Đang đăng nhập: <strong className="text-slate-900">{user.name}</strong> ({user.role})</span>
              <button type="button" onClick={logout} className="text-rose-600 font-semibold hover:underline">Đăng xuất</button>
            </div>
          )}
        </form>
      </div>
    </main>
  );
};

export default AuthPage;
