'use client';

import {
  Activity, ArrowRight, BookMarked, BookOpen, BrainCircuit, ClipboardCheck,
  FileText, Map as MapIcon, Radio, Shield, ShieldCheck, Sparkles, Timer,
} from 'lucide-react';
import { Card } from './ContentCards';
import { ROLE_LABELS } from './ui';
import { withBase } from '@/lib/basePath';

export default function HomeTab({ data, byType, go, onOpenAtlasTool }) {
  const member = data.member;
  const lectures = byType('lecture');
  const exams = byType('exam');
  const news = byType('news');
  const s = data.settings || {};
  const heroTitle = String(s.heroTitle || 'Твоя служба.\nТвоя подготовка.');
  const [line1, line2] = heroTitle.split('\n');

  return (
    <>
      {data.announcement && (
        <div className="announcement-banner">
          <Sparkles size={16} /> {data.announcement}
        </div>
      )}
      <section className="hero" style={{ '--hero-bg': `url('${withBase('/academy-home.jpg')}')` }}>
        <div className="hero-inner">
          <span className="pill-label"><ShieldCheck size={13} /> {s.heroLabel || 'УЧЕБНЫЙ ПОРТАЛ ТАГАНСКОГО ОКРУГА'}</span>
          <h1>{line1}{line2 ? <><br /><em>{line2}</em></> : null}</h1>
          <p>{s.heroNote || 'Единая академия: лекции, аттестации, заявки и учебные материалы для сотрудников МВД.'}</p>
          <div className="hero-actions">
            <button className="btn btn-primary" onClick={() => go('lectures')}>
              Начать обучение <ArrowRight size={16} />
            </button>
            <button className="btn btn-ghost" onClick={() => go('requests')}>
              Записаться на курс
            </button>
          </div>
        </div>
        <div className="hero-emblem">
          <Shield size={150} strokeWidth={0.55} />
          <strong>АУВД</strong>
        </div>
        <span className="hero-serial">{s.heroSerial || 'ЦАО / ТАГАНСКИЙ / 2026'}</span>
      </section>

      <div className="stats">
        <button type="button" className="stat" onClick={() => go('lectures')} style={{ textAlign: 'left' }}>
          <BookOpen size={19} className="stat-icon" />
          <small>ЛЕКЦИИ</small>
          <strong>{lectures.length}</strong>
          <span>учебных материала</span>
        </button>
        <button type="button" className="stat" onClick={() => go('exams')} style={{ textAlign: 'left' }}>
          <ClipboardCheck size={19} className="stat-icon" />
          <small>ЭКЗАМЕНЫ</small>
          <strong>{exams.length}</strong>
          <span>доступных тестов</span>
        </button>
        <button type="button" className="stat" onClick={() => go('profile')} style={{ textAlign: 'left' }}>
          <Activity size={19} className="stat-icon" />
          <small>МОЙ ДОСТУП</small>
          <strong className="word">{ROLE_LABELS[member?.role || 'guest']}</strong>
          <span>{member?.department || 'Гостевой режим'}</span>
        </button>
        <button type="button" className="stat" onClick={() => go('atlas')} style={{ textAlign: 'left' }}>
          <BrainCircuit size={19} className="stat-icon" />
          <small>АТЛАС</small>
          <strong className="word">Атлас AI</strong>
          <span>Помощник по правилам и НПА</span>
        </button>
      </div>

      {member && (
        <div className="duty-quick-bar">
          <span className="duty-quick-label">НА СМЕНУ</span>
          <button type="button" onClick={() => onOpenAtlasTool?.('timer')}>
            <Timer size={14} /> Задержание и арест
          </button>
          <button type="button" onClick={() => go('cheat')}>
            <BookMarked size={14} /> Шпаргалка НПА
          </button>
          <button type="button" onClick={() => go('map')}>
            <MapIcon size={14} /> Карта округа
          </button>
          <button type="button" onClick={() => onOpenAtlasTool?.('emotes')}>
            <FileText size={14} /> Отыгровки (/me)
          </button>
          <button type="button" onClick={() => onOpenAtlasTool?.('radio')}>
            <Radio size={14} /> Доклады в рацию
          </button>
        </div>
      )}

      <div className="section-head compact">
        <div>
          <span className="overline">АКАДЕМИЯ</span>
          <h2>Основные разделы</h2>
        </div>
      </div>

      <div className="stats" style={{ marginBottom: 42 }}>
        {[
          { icon: BookOpen, title: 'Лекции', sub: 'Подготовка курсантов', tab: 'lectures' },
          { icon: ClipboardCheck, title: 'Экзамены', sub: 'Аттестация и оценки', tab: 'exams' },
          { icon: FileText, title: 'Документы', sub: 'Регламенты и справочники', tab: 'materials' },
          { icon: BrainCircuit, title: 'Атлас AI', sub: 'Помощник по RMRP', tab: 'atlas' },
          { icon: MapIcon, title: 'Карта округа', sub: 'Посты и объекты УВД', tab: 'map' },
          { icon: Shield, title: 'Повышения', sub: 'Звания, баллы, требования', tab: 'ranks' },
        ].map(f => {
          const Icon = f.icon;
          return (
            <button className="stat" key={f.tab} onClick={() => go(f.tab)} style={{ textAlign: 'left' }}>
              <span className="stat-icon"><Icon size={20} /></span>
              <strong className="word" style={{ marginTop: 22 }}>{f.title}</strong>
              <span>{f.sub}</span>
            </button>
          );
        })}
      </div>

      <div className="section-head compact">
        <div>
          <span className="overline">СВОДКА</span>
          <h2>Новости академии</h2>
        </div>
      </div>
      <div className="cards">
        {news.map((n, i) => <Card key={n.id} item={n} index={i} />)}
        {!news.length && <div className="panel empty">Новостей пока нет.</div>}
      </div>
    </>
  );
}
