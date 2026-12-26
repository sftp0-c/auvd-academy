'use client';

import { useEffect, useState } from 'react';
import { TABS } from './admin/constants';
import NewsAdmin from './admin/NewsAdmin';
import QuestionsAdmin from './admin/QuestionsAdmin';
import ExamsAdmin from './admin/ExamsAdmin';
import GlossaryAdmin from './admin/GlossaryAdmin';
import ContentAdmin from './admin/ContentAdmin';
import UsersAdmin from './admin/UsersAdmin';
import PermissionsAdmin from './admin/PermissionsAdmin';
import SettingsAdmin from './admin/SettingsAdmin';
import BackupAdmin from './admin/BackupAdmin';
import AuditAdmin from './admin/AuditAdmin';
import AnalyticsAdmin from './admin/AnalyticsAdmin';
import RanksAdmin from './admin/RanksAdmin';
import MapAdmin from './admin/MapAdmin';
import SystemAdmin from './admin/SystemAdmin';

export default function AdminCenter({ data, postAction, adminAction, reload, admin, onOpenDossier, initialTab = '', onConsumeInitialTab }) {
  const can = data?.can || {};
  const role = data?.member?.role;
  const isStaff = admin || ['instructor', 'leadership'].includes(role);
  const [glossaryPrefill, setGlossaryPrefill] = useState(null);

  const access = id => {
    if (admin) return true;
    const map = {
      news: can.newsEdit,
      questions: can.interviewsEdit,
      exams: can.examsEdit,
      glossary: can.glossaryEdit,
      content: can.contentEdit,
      settings: can.settingsEdit,
      ranks: can.ranksEdit,
      map: can.settingsEdit || can.contentEdit,
      users: false,
      permissions: false,
      backup: false,
      audit: false,
      analytics: role === 'leadership',
      system: false,
    };
    return !!map[id];
  };

  const allowed = TABS.filter(t => access(t.id)).map(t => t.id);
  const [tab, setTab] = useState(() => {
    try {
      const saved = localStorage.getItem('auvd-admin-tab') || '';
      if (saved && allowed.includes(saved)) return saved;
    } catch {}
    return allowed[0] || 'news';
  });

  // запоминаем вкладку админки, чтобы не сбрасывалась при обновлении страницы
  useEffect(() => {
    try { localStorage.setItem('auvd-admin-tab', tab); } catch {}
  }, [tab]);

  useEffect(() => {
    if (initialTab && allowed.includes(initialTab)) {
      setTab(initialTab);
      onConsumeInitialTab?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTab]);

  if (!isStaff || !allowed.length) {
    return <div className="panel empty">Недостаточно прав для управления академией.</div>;
  }

  const activeTab = allowed.includes(tab) ? tab : allowed[0];

  const handleAddToGlossary = item => {
    setGlossaryPrefill(item);
    setTab('glossary');
  };

  return (
    <>
      <div className="section-head">
        <div>
          <span className="overline">УПРАВЛЕНИЕ</span>
          <h1>Админ-панель</h1>
          <p>Новости, вопросы обзвонов, экзамены, материалы, права, аналитика и журнал действий.</p>
        </div>
      </div>

      <div className="admin-tabs">
        {TABS.filter(t => allowed.includes(t.id)).map(t => {
          const Icon = t.icon;
          return (
            <button key={t.id} className={`admin-tab ${activeTab === t.id ? 'is-active' : ''}`} onClick={() => setTab(t.id)}>
              <Icon size={15} /> {t.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'news' && <NewsAdmin data={data} adminAction={adminAction} reload={reload} />}
      {activeTab === 'questions' && <QuestionsAdmin data={data} adminAction={adminAction} reload={reload} />}
      {activeTab === 'exams' && <ExamsAdmin adminAction={adminAction} reload={reload} />}
      {activeTab === 'glossary' && <GlossaryAdmin adminAction={adminAction} prefill={glossaryPrefill} onClearPrefill={() => setGlossaryPrefill(null)} />}
      {activeTab === 'content' && <ContentAdmin data={data} adminAction={adminAction} reload={reload} />}
      {activeTab === 'users' && <UsersAdmin data={data} postAction={postAction} onOpenDossier={onOpenDossier} />}
      {activeTab === 'permissions' && <PermissionsAdmin data={data} adminAction={adminAction} reload={reload} />}
      {activeTab === 'settings' && <SettingsAdmin data={data} adminAction={adminAction} reload={reload} admin={admin} />}
      {activeTab === 'backup' && <BackupAdmin adminAction={adminAction} reload={reload} />}
      {activeTab === 'audit' && <AuditAdmin />}
      {activeTab === 'analytics' && <AnalyticsAdmin adminAction={adminAction} onAddToGlossary={access('glossary') ? handleAddToGlossary : null} />}
      {activeTab === 'ranks' && <RanksAdmin adminAction={adminAction} reload={reload} />}
      {activeTab === 'map' && <MapAdmin />}
      {activeTab === 'system' && <SystemAdmin adminAction={adminAction} reload={reload} />}
    </>
  );
}
