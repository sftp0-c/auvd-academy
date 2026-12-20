'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, LockKeyhole, ShieldCheck } from 'lucide-react';

export default function LoginPage() {
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async e => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: isRegister ? 'register' : 'login', email, password, name }),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Ошибка входа');
      window.location.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка соединения');
      setLoading(false);
    }
  };

  return (
    <>
      <div className="app-bg" />
      <main className="auth-screen">
        <section className="auth-card">
          <div className="auth-mark">
            <ShieldCheck size={22} /> АКАДЕМИЯ УВД <span>ТАГАНСКИЙ ОКРУГ</span>
          </div>
          <h1>{isRegister ? 'Создать аккаунт' : 'Личный кабинет'}</h1>
          <p>Персональные курсы, экзамены, доступы и профиль персонажа.</p>

          <div className="auth-switch">
            <button type="button" className={!isRegister ? 'active' : ''} onClick={() => { setIsRegister(false); setError(''); }}>Вход</button>
            <button type="button" className={isRegister ? 'active' : ''} onClick={() => { setIsRegister(true); setError(''); }}>Регистрация</button>
          </div>

          <form onSubmit={submit}>
            {isRegister && (
              <label className="field">
                Ваше имя
                <input
                  required minLength={2} maxLength={80} autoComplete="name"
                  value={name} onChange={e => setName(e.target.value)} placeholder="Имя Фамилия"
                />
              </label>
            )}
            <label className="field">
              Электронная почта
              <input
                required type="email" autoComplete="email"
                value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com"
              />
            </label>
            <label className="field">
              Пароль
              <input
                required type="password" minLength={10} maxLength={128}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                value={password} onChange={e => setPassword(e.target.value)}
                placeholder={isRegister ? 'Не менее 10 символов' : 'Ваш пароль'}
              />
            </label>

            {error && <div className="auth-error" role="alert">{error}</div>}

            <button type="submit" className="auth-submit" disabled={loading}>
              <LockKeyhole size={16} /> {loading ? 'Проверяем...' : isRegister ? 'Зарегистрироваться' : 'Войти'}
            </button>
          </form>

          <Link href="/" className="auth-back">
            <ArrowLeft size={15} /> Вернуться на главную
          </Link>

          <p className="auth-footnote">
            Для преподавателей и руководства уровень доступа назначает администратор.
          </p>
        </section>
      </main>
    </>
  );
}
