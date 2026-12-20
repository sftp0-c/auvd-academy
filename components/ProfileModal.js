'use client';

import { useState } from 'react';
import { Camera, Check, UserRound, X } from 'lucide-react';
import { ROLE_LABELS, initials } from './ui';

export default function ProfileModal({ member, onClose, onSave }) {
  const [characterName, setCharacterName] = useState(member.characterName || '');
  const [staticId, setStaticId] = useState(member.staticId || '');
  const [avatarData, setAvatarData] = useState(member.avatarData || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleFile = async file => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Нужно изображение JPEG, PNG или WebP'); return; }
    if (file.size > 8e6) { setError('Максимальный размер исходного фото — 8 МБ'); return; }
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 256;
      const ctx = canvas.getContext('2d');
      const side = Math.min(bitmap.width, bitmap.height);
      ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, 256, 256);
      bitmap.close();
      const dataUrl = canvas.toDataURL('image/jpeg', 0.72);
      if (dataUrl.length > 300000) throw new Error('Фото получилось слишком большим');
      setAvatarData(dataUrl);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Не удалось загрузить фото');
    }
  };

  const save = async () => {
    setSaving(true);
    const ok = await onSave({ characterName, staticId, avatarData });
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-label="Профиль персонажа">
        <button className="modal-close" onClick={onClose} aria-label="Закрыть"><X size={19} /></button>
        <h2>Профиль персонажа</h2>
        <p>Имя и статик нужны, чтобы инструктор узнал вас в академии.</p>

        <div className="passport">
          <div className="passport-top">
            <span>УДОСТОВЕРЕНИЕ</span>
            <span>АКАДЕМИЯ УВД</span>
          </div>
          <div className="passport-main">
            <label className="passport-photo" title="Загрузить фото персонажа">
              {avatarData ? <img src={avatarData} alt="Фото персонажа" /> : <span>{initials(characterName) || <UserRound size={32} />}</span>}
              <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => handleFile(e.target.files?.[0])} />
              <i><Camera size={13} /></i>
            </label>
            <div className="passport-info">
              <strong>{characterName || 'Имя персонажа'}</strong>
              <span>Статик <b>{staticId || '000-000'}</b></span>
              <em>{ROLE_LABELS[member.role]}</em>
            </div>
          </div>
          <div className="passport-hint">Нажмите на фото, чтобы загрузить снимок</div>
        </div>

        <label className="field">
          Имя персонажа
          <input value={characterName} onChange={e => setCharacterName(e.target.value)} placeholder="Дмитрий Маслов" />
          <small>Как в игре: имя и фамилия персонажа.</small>
        </label>
        <label className="field">
          Статик
          <input value={staticId} onChange={e => setStaticId(e.target.value)} placeholder="478-975" />
          <small>Номер персонажа из игры, например 478-975.</small>
        </label>

        {error && <p className="profile-error" role="alert">{error}</p>}

        <div className="profile-actions">
          <button className="profile-save" disabled={saving} onClick={save}>
            <Check size={15} /> {saving ? 'Сохранение...' : 'Сохранить профиль'}
          </button>
          <button className="profile-cancel" onClick={onClose}>Отмена</button>
        </div>
      </section>
    </div>
  );
}
