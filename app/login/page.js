'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, KeyRound, LockKeyhole, ShieldCheck } from 'lucide-react';
import { apiFetch, withBase } from '@/lib/basePath';

export default function LoginPage() {
  const [isRegister, setIsRegister] = useState(false);
  const [login, setLogin] = useState('');
  const [staticId, setStaticId] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [role, setRole] = useState('cadet');
  const [inviteRequired, setInviteRequired] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    apiFetch('/api/auth', { cache: 'no-store' })
      .then(r => r.json())
      .then(j => { if (j && typeof j.inviteRequired === 'boolean') setInviteRequired(j.inviteRequired); })
      .catch(() => {});
  }, []);

  const submit = async e => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isRegister
            ? { action: 'register', login, staticId, password, inviteCode, role }
            : { action: 'login', login, password }
        ),
      });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Ошибка входа');
      window.location.replace(withBase('/'));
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
          <h1>{isRegister ? 'Создать аккаунт' : 'Вход в академию'}</h1>
          <p>Лекции, экзамены, база знаний и личный кабинет сотрудника.</p>

          <div className="auth-switch">
            <button type="button" className={!isRegister ? 'active' : ''} onClick={() => { setIsRegister(false); setError(''); }}>Вход</button>
            <button type="button" className={isRegister ? 'active' : ''} onClick={() => { setIsRegister(true); setError(''); }}>Регистрация</button>
          </div>

          <form onSubmit={submit}>
            <label className="field">
              Ник
              <input
                required minLength={2} maxLength={40} autoComplete="username"
                value={login} onChange={e => setLogin(e.target.value)} placeholder="Иван Кузнецов"
              />
            </label>
            {isRegister && (
              <label className="field">
                Статик
                <input
                  required pattern="\d{3}-\d{3}" title="Формат: 478-975"
                  value={staticId} onChange={e => setStaticId(e.target.value)} placeholder="478-975"
                />
              </label>
            )}
            <label className="field">
              Пароль
              <input
                required type="password" minLength={6} maxLength={128}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                value={password} onChange={e => setPassword(e.target.value)}
                placeholder={isRegister ? 'Не менее 6 символов' : 'Ваш пароль'}
              />
            </label>
            {isRegister && (
              <label className="field">
                Кто вы
                <select value={role} onChange={e => setRole(e.target.value)}>
                  <option value="cadet1">Академист 1 курса</option>
                  <option value="cadet2">Академист 2 курса</option>
                  <option value="cadet">Курсант (без курса)</option>
                </select>
              </label>
            )}
            {isRegister && inviteRequired && (
              <label className="field">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <KeyRound size={13} /> Инвайт-код
                </span>
                <input
                  required maxLength={64} autoComplete="off"
                  value={inviteCode} onChange={e => setInviteCode(e.target.value)}
                  placeholder="Запросите код у инструктора"
                />
              </label>
            )}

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
