// frontend/src/pages/Login.tsx
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LogIn, HardHat } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const Login: React.FC = () => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { login } = useAuth();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await login(username, password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.response?.data?.detail || 'Invalid username or password');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <style>{`
        @keyframes floatUpDown {
          0%   { transform: translateY(0px);   }
          50%  { transform: translateY(-40px); }
          100% { transform: translateY(0px);   }
        }
        .ball {
          position: absolute;
          border-radius: 50%;
          animation: floatUpDown ease-in-out infinite;
          pointer-events: none;
          filter: blur(1px);
        }
        
        /* Make placeholder text black */
        .login-input::placeholder {
          color: #000000 !important;
          opacity: 0.7;
          font-weight: 400;
        }
      `}</style>

      <div
        className="min-h-screen flex items-center justify-center px-4"
        style={{
          backgroundImage: "url('/images/background.jpg')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
          position: 'relative'
        }}
      >
        <div
          className="relative z-10 w-full max-w-md rounded-2xl p-8"
          style={{
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            border: '1px solid rgba(255, 255, 255, 0.88)',
            boxShadow: '0 25px 50px rgba(0,0,0,0.3)',
            zIndex: 10,
            background: 'rgba(225, 255, 195, 0.25)'
          }}
        >
          <div className="text-center mb-8">
            <div className="flex justify-center mb-4">
              <div
                className="w-20 h-20 rounded-2xl flex items-center justify-center"
                style={{ background: 'rgba(255,255,255,0.2)', border: '1px solid rgba(255,255,255,0.3)' }}
              >
                <HardHat className="w-10 h-10 text-white" />
              </div>
            </div>
            <h1 className="text-3xl font-bold text-white">PPE Detection System</h1>
            <p className="mt-2" style={{ color: 'rgba(255,255,255,0.7)' }}>Sign in to access the dashboard</p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-5">
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: 'rgba(255,255,255,0.85)' }}>
                Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="login-input w-full px-4 py-3 rounded-xl focus:outline-none"
                placeholder="Enter your username"
                required
                style={{
                  background: 'rgba(255,255,255,0.15)',
                  border: '1px solid rgba(255,255,255,0.25)',
                  color: 'black', // changed from 'white' to 'black'
                }}
                onFocus={e => (e.target.style.border = '1px solid rgba(255,255,255,0.6)')}
                onBlur={e => (e.target.style.border = '1px solid rgba(255,255,255,0.25)')}
              />
            </div>
            <div>
              <label className="block text-sm font-medium mb-2" style={{ color: 'rgba(255,255,255,0.85)' }}>
                Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="login-input w-full px-4 py-3 rounded-xl focus:outline-none"
                placeholder="Enter your password"
                required
                style={{
                  background: 'rgba(255,255,255,0.15)',
                  border: '1px solid rgba(255,255,255,0.25)',
                  color: 'black', // changed from 'white' to 'black'
                }}
                onFocus={e => (e.target.style.border = '1px solid rgba(255,255,255,0.6)')}
                onBlur={e => (e.target.style.border = '1px solid rgba(255,255,255,0.25)')}
              />
            </div>

            {error && (
              <div className="p-3 rounded-xl text-sm" style={{ background: 'rgba(239,68,68,0.2)', color: '#fca5a5', border: '1px solid rgba(239,68,68,0.3)' }}>
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center space-x-2 py-3 rounded-xl font-semibold transition-all duration-200 disabled:opacity-50"
              style={{
                background: 'linear-gradient(135deg, #74e070, #3bbb09)',
                color: 'white',
                border: 'none',
                boxShadow: '0 4px 20px rgba(249,115,22,0.4)',
                cursor: loading ? 'not-allowed' : 'pointer',
              }}
              onMouseEnter={e => { if (!loading) (e.currentTarget.style.transform = 'translateY(-1px)'); }}
              onMouseLeave={e => { (e.currentTarget.style.transform = 'translateY(0)'); }}
            >
              <LogIn className="w-5 h-5" />
              <span>{loading ? 'Logging in...' : 'Login'}</span>
            </button>
          </form>
        </div>
      </div>
    </>
  );
};

export default Login;