import React, { useState } from 'react';
import { ArrowRight, ChevronDown, ChevronUp, LogOut, Save } from 'lucide-react';
import type {
  BehaviorProfile,
  BigFiveScores,
  BirthProfile,
  Language,
  LifeCategoryReport,
  PredictionRecord,
  ScreenId,
  UserAccount,
} from '../../lib/types';
import type { BatTuChart } from '../../lib/calculations/battu';
import type { TuViChart } from '../../lib/calculations/tuvi';
import type { NatalChart } from '../../lib/calculations/astrology';
import type { NumerologyReport } from '../../lib/calculations/numerology';
import { evaluatePredictions } from '../../lib/forecast/metrics';
import { CITY_PRESETS, validateBirthInput } from '../../lib/calculations/birthValidation';
import { KNOWLEDGE_SOURCES, buildKnowledgeGraph } from '../../lib/knowledge/graph';
import { NAV_LABELS, formatNum, formatPct } from '../../lib/i18n';
import { ElementBalanceChart, KnowledgeGraphSVG, NatalWheelSVG } from '../charts/CosmicCharts';
import { EpistemicText, Panel, SectionHeader } from '../ui/Primitives';
import { UserAvatar } from '../ui/GoogleBrand';
import { AnimatedNumber } from '../ui/SmartEffects';
import { MeridianHeaderLine, SacredMandala } from '../ui/SacredEffects';
import { DailyPulseWidget } from '../ui/DailyPulseWidget';
import { DailyHexagramWidget } from '../ui/DailyHexagramWidget';
import { DecisionMirrorWidget } from '../ui/DecisionMirrorWidget';
import { EveningReflectionWidget } from '../ui/EveningReflectionWidget';
import { ConvergencePanel } from '../ui/ConvergencePanel';
import { UpcomingEventsStrip } from '../ui/UpcomingEventsStrip';
import type { ShareCardVariant } from '../../lib/share/destinyCard';
import type { BirthSaveResult } from '../ui/BirthRequiredCard';

export function DashboardScreen({
  lang,
  user,
  birth,
  batTu,
  tuVi,
  natal,
  numerology,
  predictions,
  bigFive,
  onNavigate,
  onOpenShareCard,
}: {
  lang: Language;
  user: UserAccount | null;
  birth: BirthProfile | null;
  batTu: BatTuChart | null;
  tuVi: TuViChart | null;
  natal: NatalChart | null;
  numerology: NumerologyReport | null;
  predictions: PredictionRecord[];
  bigFive: BigFiveScores | null;
  onNavigate: (s: ScreenId) => void;
  onOpenShareCard: (variant: ShareCardVariant) => void;
}) {
  const isVi = lang === 'vi';
  const stats = evaluatePredictions(predictions);

  return (
    <div className="space-y-6">
      <div className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/15 bg-[#0A1020]/55 px-5 py-5 sm:px-6">
        <SacredMandala
          className="absolute -right-24 -top-24 hidden h-64 w-64 sm:block"
          subtle
        />
        <div className="relative z-10">
          <SectionHeader
            eyebrow={
              user
                ? isVi
                  ? 'Không gian cá nhân'
                  : 'Personal Workspace'
                : isVi
                ? 'Phiên tạm chưa lưu máy chủ'
                : 'Temporary Local Session'
            }
            title={
              birth?.fullName
                ? isVi
                  ? `Xin chào, ${birth.fullName}`
                  : `Welcome, ${birth.fullName}`
                : user?.fullName
                ? isVi
                  ? `Xin chào, ${user.fullName}`
                  : `Welcome, ${user.fullName}`
                : isVi
                ? 'Không gian Thiên Mệnh AI'
                : 'Thiên Mệnh AI Workspace'
            }
            subtitle={
              birth && batTu
                ? isVi
                  ? `${birth.day}/${birth.month}/${birth.year} · ${birth.birthPlace} · Lưu niên ${batTu.currentYearPillar.year} (${batTu.currentYearPillar.canChi})`
                  : `${birth.day}/${birth.month}/${birth.year} · ${birth.birthPlace} · Year ${batTu.currentYearPillar.year} (${batTu.currentYearPillar.canChi})`
                : isVi
                ? 'Nhập ngày giờ sinh thật của bạn để tính toán lá số xác định — không sử dụng dữ liệu mẫu giả lập.'
                : 'Enter your real birth details to compute deterministic charts — zero fake data.'
            }
            lang={lang}
            action={
              <button
                type="button"
                onClick={() => onNavigate('birth-input')}
                className="btn-sheen min-h-[42px] rounded-xl border border-[#D4AF37]/40 bg-[#D4AF37]/8 px-4 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/15 whitespace-nowrap cursor-pointer"
              >
                {isVi ? 'Cập nhật dữ liệu sinh' : 'Edit Birth Data'}
              </button>
            }
          />
          <MeridianHeaderLine lang={lang} className="mt-3" />
        </div>
      </div>

      {/* Daily Cosmic Pulse & Habit Streak Centerpiece */}
      <DailyPulseWidget
        lang={lang}
        birth={birth}
        batTu={batTu}
        natal={natal}
        onOpenShareCard={onOpenShareCard}
        onNavigate={onNavigate}
      />

      {/* Live Annual Events & Smart Astronomical Countdown Strip */}
      <UpcomingEventsStrip
        lang={lang}
        birth={birth}
        predictions={predictions}
        onNavigate={onNavigate}
      />

      {/* Exclusive Private-Advisory Triad (Personal Codex · 10-Year Map · Bias Court) */}
      <section aria-label={isVi ? 'Chiến lược độc quyền' : 'Exclusive Advisory'} className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-1">
          <h2 className="font-display text-xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Chiến lược độc quyền' : 'Exclusive Advisory'}
          </h2>
          <span className="text-xs text-slate-400">
            {isVi ? 'Đồng bộ dữ liệu thật · Không cần API Key' : 'Live data synced · Zero API Key'}
          </span>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              id: 'personal-codex' as ScreenId,
              index: 'I',
              title: isVi ? 'Hiến Pháp Cá Nhân Sống' : 'Living Personal Codex',
              meta:
                stats.verifiedCount >= 5
                  ? `v2.0 · ${stats.verifiedCount} ${isVi ? 'mẫu xác minh' : 'verified'}`
                  : stats.verifiedCount >= 1
                  ? `v1.2 · ${stats.verifiedCount} ${isVi ? 'mẫu xác minh' : 'verified'}`
                  : bigFive
                  ? 'v1.1'
                  : 'v1.0',
              desc: isVi
                ? '5 điều luật chiến lược chưng cất từ Đông – Tây, tâm lý và hiệu chuẩn thực tế.'
                : 'Five strategic laws forged from East–West charts, psychology, and calibration.',
              cta: isVi ? 'Mở văn kiện' : 'Open Codex',
            },
            {
              id: 'decade-map' as ScreenId,
              index: 'II',
              title: isVi ? 'Bản Đồ Thế Cờ 10 Năm' : '10-Year Strategic Map',
              meta: batTu
                ? `${new Date().getFullYear()}–${new Date().getFullYear() + 9}`
                : isVi
                ? 'Cần ngày sinh'
                : 'Birth data needed',
              desc: isVi
                ? 'Mô phỏng 3 quỹ đạo Tấn công · Giữ nguyên · Phòng thủ theo Đại Vận và Mộc – Thổ tinh.'
                : 'Simulate Expand, Baseline, and Defend arcs across Luck Pillars and outer cycles.',
              cta: isVi ? 'Xem bản đồ' : 'View Map',
            },
            {
              id: 'bias-court' as ScreenId,
              index: 'III',
              title: isVi ? 'Tòa Án Thiên Kiến' : 'Bias Court',
              meta: isVi ? 'Phản biện không nịnh' : 'Zero-flattery audit',
              desc: isVi
                ? 'Tìm lý do sụp đổ số 1, đặt ngưỡng Kill-Switch và khóa thẳng vào Sổ cái SHA-256.'
                : 'Surface the #1 failure mode, set a hard Kill-Switch, and lock to the Ledger.',
              cta: isVi ? 'Mở phiên tòa' : 'Run Trial',
            },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className="panel-luxury tilt-luxury group flex flex-col justify-between gap-4 rounded-2xl border border-[#D4AF37]/20 bg-[#0A1020]/88 p-5 text-left transition hover:border-[#D4AF37]/50 cursor-pointer"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-[#D4AF37]">{item.index}</span>
                  <span className="font-mono tabular-nums text-slate-400">{item.meta}</span>
                </div>
                <h3 className="font-display text-xl font-semibold text-[#F5F2EA]">
                  {item.title}
                </h3>
                <p className="text-xs leading-relaxed text-slate-300">{item.desc}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5C76B] transition group-hover:translate-x-0.5">
                <span>{item.cta}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              id: 'astrolabe' as ScreenId,
              index: 'IV',
              title: isVi ? 'Thiên Cầu Cơ Khí Sống' : 'Precision Astrolabe',
              meta: batTu
                ? `${batTu.currentYearPillar.year} · ${batTu.currentYearPillar.canChi}`
                : isVi
                ? 'Cần ngày sinh'
                : 'Birth data needed',
              desc: isVi
                ? 'Cỗ máy đồng thau tương tác hợp nhất 12 cung Tử Vi, 12 Hoàng Đạo, quá cảnh J2000.0 và vòng xoay thời gian thực.'
                : 'Interactive brass horology instrument uniting 12 Tử Vi palaces, Tropical Zodiac, and live J2000.0 transits.',
              cta: isVi ? 'Xoay thiên cầu' : 'Launch Astrolabe',
            },
            {
              id: 'life-chronicle' as ScreenId,
              index: 'V',
              title: isVi ? 'Trục Thời Gian Ký Ức' : 'Living Life-Arc Chronicle',
              meta: birth
                ? `${birth.year}–${new Date().getFullYear() + 10}`
                : isVi
                ? 'Cần ngày sinh'
                : 'Birth data needed',
              desc: isVi
                ? 'Đường sóng cuộc đời từ năm sinh đến +10 năm, ghim cột mốc SHA-256 và đối chiếu trực tiếp Sổ cái dự báo.'
                : 'Life-wave timeline from birth to +10 yrs with SHA-256-sealed milestones and synced Ledger forecasts.',
              cta: isVi ? 'Mở biên niên' : 'Open Chronicle',
            },
            {
              id: 'sanctuary' as ScreenId,
              index: 'VI',
              title: isVi ? 'Buồng Cộng Hưởng Ngũ Hành' : 'Resonance Sanctuary',
              meta: batTu?.dayMaster?.favorableElements?.[0]
                ? `${batTu.dayMaster.favorableElements[0]} · 432Hz`
                : 'A = 432Hz',
              desc: isVi
                ? 'Âm thanh Ngũ Âm sinh tạo thời gian thực và hình học thiêng đồng bộ nhịp thở theo Dụng Thần & Tiết Khí.'
                : 'Real-time 432Hz soundscape and sacred breathing geometry synced to your balancing element & Solar Term.',
              cta: isVi ? 'Vào buồng cộng hưởng' : 'Enter Sanctuary',
            },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className="panel-luxury tilt-luxury group flex flex-col justify-between gap-4 rounded-2xl border border-[#D4AF37]/20 bg-[#0A1020]/88 p-5 text-left transition hover:border-[#D4AF37]/50 cursor-pointer"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-[#D4AF37]">{item.index}</span>
                  <span className="font-mono tabular-nums text-slate-400">{item.meta}</span>
                </div>
                <h3 className="font-display text-xl font-semibold text-[#F5F2EA]">
                  {item.title}
                </h3>
                <p className="text-xs leading-relaxed text-slate-300">{item.desc}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5C76B] transition group-hover:translate-x-0.5">
                <span>{item.cta}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            {
              id: 'pattern-radar' as ScreenId,
              index: 'VII',
              title: isVi ? 'Radar Quy Luật Cá Nhân' : 'Personal Pattern Radar',
              meta: isVi ? 'Dữ liệu thật 100%' : 'Real-log synthesis',
              desc: isVi
                ? 'Đối chiếu dữ liệu từ Nhịp Ngày, Gương Quyết Định và Buồng Cộng Hưởng theo thứ, tuần trăng và Can Ngày.'
                : 'Cross-reference real Daily Pulse, Decision Mirror, and Sanctuary logs with weekdays, moon phases & stems.',
              cta: isVi ? 'Mở radar quy luật' : 'Open Pattern Radar',
            },
            {
              id: 'meridian-atlas' as ScreenId,
              index: 'VIII',
              title: isVi ? 'Bản Đồ Địa – Khí Toàn Cầu' : 'Global Meridian Atlas',
              meta: isVi ? '18 thành phố + Tùy chỉnh' : '18 cities + Custom',
              desc: isVi
                ? 'Giờ Mặt Trời thật theo kinh độ, bình minh/hoàng hôn, hướng Bát Trạch và kinh tuyến thiên văn MC/IC.'
                : 'True Solar Time by longitude, sunrise/sunset, Eight Mansions bearings & natal MC/IC meridian lines.',
              cta: isVi ? 'Khám phá bản đồ' : 'Explore Atlas',
            },
            {
              id: 'solar-compass' as ScreenId,
              index: 'IX',
              title: isVi ? 'La Bàn AR & Nắng Thực' : 'AR Compass & Solar Time',
              meta: isVi ? 'GPS · Camera AR' : 'GPS · Camera AR',
              desc: isVi
                ? 'Đồng hồ Giờ Mặt Trời thực theo GPS, đường nắng trong ngày, góc chống lóa và la bàn Camera AR/2D đối chiếu Bát Trạch.'
                : 'Live GPS True Solar Time, daily sun arc, glare guidance & Camera AR / 2D compass synced with Eight Mansions.',
              cta: isVi ? 'Mở la bàn AR' : 'Open AR Compass',
            },
            {
              id: 'bio-pulse' as ScreenId,
              index: 'X',
              title: isVi ? 'Cảm Biến Nhịp Tim rPPG' : 'Optical Pulse Sensor',
              meta: isVi ? 'Camera rPPG · 432Hz' : 'Camera rPPG · 432Hz',
              desc: isVi
                ? 'Đo nhịp tim ước tính & chỉ số tĩnh tại bằng camera sau, tự đồng bộ nhịp thở phù hợp sang Buồng Cộng Hưởng.'
                : 'Estimate pulse & calm readiness via rear camera and hand off your ideal breathing cadence to Sanctuary.',
              cta: isVi ? 'Đo nhịp tĩnh tại' : 'Start Pulse Scan',
            },
            {
              id: 'sky-dome' as ScreenId,
              index: 'XI',
              title: isVi ? 'Vòm Sao Thực Tại AR' : 'AR Sky Dome',
              meta: isVi ? 'GPS · Camera AR · Transit' : 'GPS · AR · Transits',
              desc: isVi
                ? 'Chiếu vị trí 7 hành tinh cổ điển & 12 cung Hoàng Đạo lên bầu trời thực tại GPS kèm góc chiếu Transit bản đồ sao gốc.'
                : 'Project 7 classical planets & 12 Zodiac markers onto your live GPS sky with active natal transit highlights.',
              cta: isVi ? 'Mở vòm sao AR' : 'Open Sky Dome',
            },
            {
              id: 'element-lens' as ScreenId,
              index: 'XII',
              title: isVi ? 'Thấu Kính Ngũ Hành' : 'Five-Element Lens',
              meta: isVi ? 'Camera · Phổ màu' : 'Camera · Colorimetry',
              desc: isVi
                ? 'Tách 3 gam màu chủ đạo từ camera hoặc ảnh, chấm điểm hài hòa Dụng Thần Bát Tự và gợi ý 1 màu nhấn cân bằng.'
                : 'Extract dominant hues from camera or photo, score Five-Element harmony, and suggest one balancing accent.',
              cta: isVi ? 'Quét phổ màu' : 'Scan Colors',
            },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className="panel-luxury tilt-luxury group flex flex-col justify-between gap-4 rounded-2xl border border-[#D4AF37]/20 bg-[#0A1020]/88 p-5 text-left transition hover:border-[#D4AF37]/50 cursor-pointer"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono text-[#D4AF37]">{item.index}</span>
                  <span className="font-mono tabular-nums text-slate-400">{item.meta}</span>
                </div>
                <h3 className="font-display text-xl font-semibold text-[#F5F2EA]">
                  {item.title}
                </h3>
                <p className="text-xs leading-relaxed text-slate-300">{item.desc}</p>
              </div>
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5C76B] transition group-hover:translate-x-0.5">
                <span>{item.cta}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* Daily One-Cast I Ching Ritual (3D antique brass coins + daily lock) */}
      <DailyHexagramWidget
        lang={lang}
        user={user}
        birth={birth}
        onNavigate={onNavigate}
      />

      {/* Proprietary 24h Decision Mirror & Personal Calibration Loop */}
      <DecisionMirrorWidget
        lang={lang}
        user={user}
        birth={birth}
        batTu={batTu}
        natal={natal}
      />

      {/* 30-Second Evening Reflection, Graceful Streak & Daily Wisdom Card */}
      <EveningReflectionWidget
        lang={lang}
        user={user}
        birth={birth}
        batTu={batTu}
        natal={natal}
      />

      {/* Exclusive ODF 5-System Cross-Validation Convergence Matrix */}
      {batTu && tuVi && natal && numerology && (
        <ConvergencePanel
          lang={lang}
          batTu={batTu}
          tuVi={tuVi}
          natal={natal}
          numerology={numerology}
          bigFive={bigFive}
          onNavigate={onNavigate}
        />
      )}

      {/* Core Metric Strip — Clean single-level cards with tabular numbers */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Panel className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
            <span className="truncate">{isVi ? 'Bát Tự Nhật Chủ' : 'Day Master'}</span>
            <EpistemicText kind="SYMBOLIC" lang={lang} />
          </div>
          <p className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {batTu ? `${batTu.dayMaster.stemName} · ${batTu.dayMaster.element}` : '—'}
          </p>
          <p className="text-xs text-slate-400">
            {batTu
              ? isVi
                ? `Ước tính ${batTu.dayMaster.strengthEstimate} (${batTu.dayMaster.strengthScore}/100 quy ước)`
                : `${batTu.dayMaster.strengthEstimate} (${batTu.dayMaster.strengthScore}/100)`
              : isVi
              ? 'Chưa nhập dữ liệu sinh'
              : 'No birth data yet'}
          </p>
        </Panel>

        <Panel className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
            <span className="truncate">{isVi ? 'Tử Vi · Mệnh' : 'Tu Vi Palace'}</span>
            <EpistemicText kind="SYMBOLIC" lang={lang} />
          </div>
          <p className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {tuVi ? `${tuVi.menhBranchName} · ${tuVi.cucName}` : '—'}
          </p>
          <p className="text-xs text-slate-400">
            {tuVi ? tuVi.lunarDateLabel : isVi ? 'Chưa nhập dữ liệu sinh' : 'No birth data yet'}
          </p>
        </Panel>

        <Panel className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
            <span className="truncate">{isVi ? 'Chiêm tinh · Số' : 'Astrology'}</span>
            <EpistemicText kind="SYMBOLIC" lang={lang} />
          </div>
          <p className="font-display text-2xl font-semibold text-[#F5F2EA]">
            {natal && numerology
              ? `${natal.sunSign.nameVi} · ${isVi ? `Số ${numerology.lifePath}` : `Path ${numerology.lifePath}`}`
              : '—'}
          </p>
          <p className="text-xs text-slate-400">
            {natal
              ? isVi
                ? `Mọc ${natal.ascendant.sign.nameVi} · Trăng ${natal.moonSign.nameVi}`
                : `ASC ${natal.ascendant.sign.nameEn} · Moon ${natal.moonSign.nameEn}`
              : isVi
              ? 'Chưa nhập dữ liệu sinh'
              : 'No birth data yet'}
          </p>
        </Panel>

        <Panel className="space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-xs text-slate-400">
            <span className="truncate">{isVi ? 'Brier Score' : 'Brier Score'}</span>
            <EpistemicText kind="VERIFIED" lang={lang} />
          </div>
          <p className="font-mono text-2xl font-semibold text-[#7DD3FC]">
            {stats.brierScore !== null ? (
              <AnimatedNumber value={stats.brierScore} decimals={3} />
            ) : (
              '—'
            )}
          </p>
          <p className="text-xs tabular-nums text-slate-400">
            {isVi
              ? `n = ${stats.verifiedCount} mẫu xác minh · ${stats.pendingCount} đang chờ`
              : `n = ${stats.verifiedCount} verified · ${stats.pendingCount} pending`}
          </p>
        </Panel>
      </div>

      {/* Asymmetric Main Row */}
      <div className="grid gap-6 lg:grid-cols-12">
        <Panel className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
              {isVi ? 'Cân bằng Ngũ Hành (Bát Tự)' : 'Five Elements Balance'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate(batTu ? 'bat-tu' : 'birth-input')}
              className="text-xs text-[#E5C76B] hover:underline cursor-pointer"
            >
              {batTu
                ? isVi
                  ? 'Xem chi tiết Tứ Trụ'
                  : 'Open Four Pillars'
                : isVi
                ? 'Nhập ngày sinh'
                : 'Enter Birth Data'}
            </button>
          </div>
          {batTu ? (
            <>
              <ElementBalanceChart distribution={batTu.elementDistribution} />
              <p className="text-xs leading-relaxed text-slate-400">
                {isVi
                  ? `Tiết khí lúc sinh: ${batTu.solarTermAtBirth}. Nhóm hành bổ trợ theo quy ước Tử Bình: ${batTu.dayMaster.favorableElements.join(', ')}.`
                  : `Birth solar term: ${batTu.solarTermAtBirth}. Balanced support elements: ${batTu.dayMaster.favorableElements.join(', ')}.`}
              </p>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#D4AF37]/25 bg-[#060913]/50 px-5 py-10 text-center">
              <p className="text-sm font-medium text-[#F5F2EA]">
                {isVi ? 'Chưa có biểu đồ Ngũ Hành' : 'No Five Elements chart yet'}
              </p>
              <p className="mt-1.5 max-w-sm text-xs text-slate-400">
                {isVi
                  ? 'Hãy nhập ngày, giờ và nơi sinh thật của bạn để hệ thống tính toán Tứ Trụ theo đúng Tiết Khí thiên văn.'
                  : 'Enter your real birth date, time, and city to compute accurate solar-term pillars.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('birth-input')}
                className="mt-4 min-h-[40px] rounded-xl bg-[#D4AF37] px-5 text-xs font-semibold text-[#060913] cursor-pointer"
              >
                {isVi ? 'Nhập dữ liệu sinh' : 'Enter Birth Data'}
              </button>
            </div>
          )}
        </Panel>

        <Panel className="lg:col-span-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
              {isVi ? 'Trạng thái hồ sơ ODF' : 'ODF Profile Completeness'}
            </h2>
            <ul className="space-y-2.5 text-sm">
              <li className="flex items-center justify-between border-b border-[#F5F2EA]/5 pb-2">
                <span className="text-slate-300">{isVi ? 'Dữ liệu sinh & múi giờ' : 'Birth & timezone data'}</span>
                <span className={`text-xs ${birth ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {birth ? (isVi ? 'Đã sẵn sàng' : 'Ready') : isVi ? 'Chưa nhập' : 'Missing'}
                </span>
              </li>
              <li className="flex items-center justify-between border-b border-[#F5F2EA]/5 pb-2">
                <span className="text-slate-300">{isVi ? 'Khảo sát tâm lý Big Five' : 'Big Five assessment'}</span>
                <span className={`text-xs ${bigFive ? 'text-emerald-300' : 'text-amber-300'}`}>
                  {bigFive ? `${isVi ? 'Đã hoàn tất' : 'Done'} (${bigFive.conscientiousness}/100)` : isVi ? 'Chưa làm' : 'Pending'}
                </span>
              </li>
              <li className="flex items-center justify-between border-b border-[#F5F2EA]/5 pb-2">
                <span className="text-slate-300">{isVi ? 'Dự báo đã khóa (Ledger)' : 'Locked predictions'}</span>
                <span className="font-mono text-xs tabular-nums text-[#7DD3FC]">{predictions.length}</span>
              </li>
              <li className="flex items-center justify-between">
                <span className="text-slate-300">{isVi ? 'Kỹ năng & Mục tiêu' : 'Goals recorded'}</span>
                <span className="font-mono text-xs tabular-nums text-[#E5C76B]">{birth?.currentGoals.length ?? 0}</span>
              </li>
            </ul>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('council')}
              className="min-h-[44px] rounded-xl bg-[#D4AF37] px-3 text-xs font-semibold text-[#060913] transition hover:bg-[#E5C76B] cursor-pointer"
            >
              {isVi ? 'Mở Hội đồng AI' : 'AI Council'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('forecast')}
              className="min-h-[44px] rounded-xl border border-[#D4AF37]/35 px-3 text-xs font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/10 cursor-pointer"
            >
              {isVi ? 'Tạo dự báo mới' : 'New Forecast'}
            </button>
          </div>
        </Panel>
      </div>

      {/* Quick Module Launchers */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { id: 'relationships' as ScreenId, title: isVi ? 'Tương hợp Đôi (Synastry)' : 'Dual-Chart Synastry', sub: isVi ? 'Tình duyên · Đồng sáng lập · Đội' : 'Partner · Co-founder · Team' },
          { id: 'timing-radar' as ScreenId, title: isVi ? 'Nhịp 12 tháng · Xuất .ics' : '12-Month Timing Radar', sub: isVi ? 'Bát Tự · Transits · Thần số' : 'Eastern · Western · Numerology' },
          { id: 'calibration' as ScreenId, title: isVi ? 'Hộ chiếu Hiệu chuẩn' : 'Calibration Passport', sub: isVi ? 'Brier · Bias · Reliability Curve' : 'Empirical calibration score' },
          { id: 'synthesis' as ScreenId, title: isVi ? '12 Chuyên mục cuộc đời' : '12 Life Categories', sub: isVi ? 'Tổng hợp 5 lớp ODF' : 'ODF 5-layer synthesis' },
          { id: 'tu-vi' as ScreenId, title: isVi ? 'Lá số Tử Vi 12 cung' : 'Tu Vi 12 Palaces', sub: isVi ? 'Nam Phái · 14 chính tinh' : '14 primary stars' },
          { id: 'ledger' as ScreenId, title: isVi ? 'Sổ cái kiểm chứng' : 'Verification Ledger', sub: isVi ? `BSS: ${formatPct(stats.brierSkillScore)}` : `BSS: ${formatPct(stats.brierSkillScore)}` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavigate(item.id)}
            className="flex min-h-[76px] items-center justify-between rounded-2xl border border-[#F5F2EA]/10 bg-[#0A1020]/70 p-4 text-left transition hover:border-[#D4AF37]/40 cursor-pointer"
          >
            <div>
              <p className="text-sm font-medium text-[#F5F2EA]">{item.title}</p>
              <p className="mt-0.5 text-xs text-slate-400">{item.sub}</p>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden="true" />
          </button>
        ))}
      </div>
    </div>
  );
}

export function ProfileScreen({
  lang,
  user,
  birth,
  bigFive,
  behavior,
  onNavigate,
  onLogout,
}: {
  lang: Language;
  user: UserAccount | null;
  birth: BirthProfile | null;
  bigFive: BigFiveScores | null;
  behavior: BehaviorProfile | null;
  onNavigate: (s: ScreenId) => void;
  onLogout: () => void;
}) {
  const isVi = lang === 'vi';
  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={isVi ? 'Tài khoản & Cá nhân hóa' : 'Personal Intelligence Profile'}
        title={isVi ? 'Hồ sơ cá nhân' : 'Profile'}
        subtitle={isVi ? 'Quản lý thông tin cơ bản, mục tiêu và sự đồng ý sử dụng bộ nhớ cá nhân.' : 'Manage identity, goals, and personal memory consent.'}
        epistemic="VERIFIED"
        lang={lang}
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel className="space-y-4">
          {user ? (
            <>
              <div className="flex items-center gap-3.5 border-b border-[#F5F2EA]/10 pb-4">
                <UserAvatar user={user} size="lg" />
                <div className="min-w-0">
                  <h2 className="truncate font-display text-2xl font-semibold text-[#F5F2EA]">{user.fullName}</h2>
                  <p className="truncate font-mono text-xs text-slate-400">{user.email}</p>
                </div>
              </div>
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between border-b border-[#F5F2EA]/5 pb-2">
                  <dt className="text-slate-400">{isVi ? 'Phương thức đăng nhập' : 'Sign-in method'}</dt>
                  <dd className="text-[#E5C76B]">
                    {user.authProvider === 'google'
                      ? isVi
                        ? 'Google (Gmail) · Đã xác minh'
                        : 'Google · Verified'
                      : isVi
                      ? 'Email & Mật khẩu'
                      : 'Email & Password'}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">{isVi ? 'Múi giờ' : 'Timezone'}</dt>
                  <dd className="font-mono text-xs text-slate-300">
                    {birth ? `${birth.timezoneIana} (UTC+${birth.timezoneOffsetHours})` : '—'}
                  </dd>
                </div>
              </dl>
              <div className="border-t border-[#F5F2EA]/10 pt-3">
                <button
                  type="button"
                  onClick={onLogout}
                  className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-rose-400/35 bg-rose-500/10 px-4 text-xs font-medium text-rose-200 transition hover:bg-rose-500/20 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isVi
                      ? user.authProvider === 'google'
                        ? 'Đăng xuất Gmail'
                        : 'Đăng xuất'
                      : 'Sign out'}
                  </span>
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">
                {isVi ? 'Phiên khách tạm thời' : 'Temporary Guest Session'}
              </h2>
              <p className="text-xs leading-relaxed text-slate-400">
                {isVi
                  ? 'Hồ sơ sinh và tùy chọn của bạn được lưu bền vững ngay trên thiết bị này (kể cả khi reload hoặc đóng ứng dụng). Đăng nhập Google (Gmail) để đồng bộ đám mây.'
                  : 'Your birth profile and preferences stay durably saved on this device even after closing the app. Sign in to sync across devices.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('auth')}
                className="min-h-[42px] rounded-xl bg-[#D4AF37] px-5 text-xs font-semibold text-[#060913] cursor-pointer"
              >
                {isVi ? 'Đăng nhập / Đăng ký' : 'Sign In / Register'}
              </button>
            </div>
          )}
        </Panel>

        <Panel className="space-y-3">
          <h2 className="font-display text-2xl font-semibold text-[#F5F2EA]">{isVi ? 'Mục tiêu ưu tiên' : 'Active Goals'}</h2>
          {!birth || birth.currentGoals.length === 0 ? (
            <p className="text-sm text-slate-400">{isVi ? 'Chưa có mục tiêu nào.' : 'No active goals yet.'}</p>
          ) : (
            <ul className="space-y-2 text-sm text-slate-300">
              {birth.currentGoals.map((g, i) => (
                <li key={i} className="border-b border-[#F5F2EA]/5 pb-2 last:border-none">
                  {i + 1}. {g}
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('birth-input')}
              className="min-h-[42px] rounded-xl bg-[#D4AF37] px-4 text-xs font-semibold text-[#060913] cursor-pointer"
            >
              {isVi ? 'Chỉnh sửa hồ sơ sinh & mục tiêu' : 'Edit Birth & Goals'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('psychology')}
              className="min-h-[42px] rounded-xl border border-[#F5F2EA]/15 px-4 text-xs font-medium text-[#F5F2EA] cursor-pointer"
            >
              {bigFive && behavior ? (isVi ? 'Xem lại Big Five' : 'Review Big Five') : (isVi ? 'Làm bài Big Five' : 'Take Big Five')}
            </button>
          </div>
        </Panel>
      </div>
    </div>
  );
}

export function BirthInputScreen({
  lang,
  initial,
  defaultFullName,
  returnScreen,
  onSave,
  onNavigate,
}: {
  lang: Language;
  initial: BirthProfile | null;
  defaultFullName?: string;
  returnScreen?: ScreenId | null;
  onSave: (p: Omit<BirthProfile, 'id' | 'userId' | 'updatedAt'>) => Promise<BirthSaveResult | void>;
  onNavigate?: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const [form, setForm] = useState({
    label: initial?.label ?? 'Hồ sơ chính',
    fullName: initial?.fullName ?? defaultFullName?.trim() ?? '',
    inputType: initial?.inputType ?? ('solar' as 'solar' | 'lunar'),
    year: initial?.year ?? ('' as number | ''),
    month: initial?.month ?? ('' as number | ''),
    day: initial?.day ?? ('' as number | ''),
    hour: initial?.hour ?? 12,
    minute: initial?.minute ?? 0,
    isLunarLeapMonth: Boolean(initial?.isLunarLeapMonth),
    timeCertainty: initial?.timeCertainty ?? ('exact' as BirthProfile['timeCertainty']),
    genderConvention: initial?.genderConvention ?? ('male' as 'male' | 'female'),
    birthPlace: initial?.birthPlace ?? 'TP. Hồ Chí Minh, Việt Nam',
    latitude: initial?.latitude ?? 10.7769,
    longitude: initial?.longitude ?? 106.7009,
    timezoneOffsetHours: initial?.timezoneOffsetHours ?? 7,
    timezoneIana: initial?.timezoneIana ?? 'Asia/Ho_Chi_Minh',
    goalsText: initial?.currentGoals.join('\n') ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const syncedInitialIdRef = React.useRef<string | null>(initial?.id ?? null);
  const autoReturnTimerRef = React.useRef<number | null>(null);

  React.useEffect(() => {
    return () => {
      if (autoReturnTimerRef.current !== null) {
        window.clearTimeout(autoReturnTimerRef.current);
      }
    };
  }, []);

  React.useEffect(() => {
    if (initial && initial.id !== syncedInitialIdRef.current) {
      syncedInitialIdRef.current = initial.id;
      setForm({
        label: initial.label,
        fullName: initial.fullName || defaultFullName?.trim() || '',
        inputType: initial.inputType,
        year: initial.year,
        month: initial.month,
        day: initial.day,
        hour: initial.hour,
        minute: initial.minute,
        isLunarLeapMonth: Boolean(initial.isLunarLeapMonth),
        timeCertainty: initial.timeCertainty,
        genderConvention: initial.genderConvention,
        birthPlace: initial.birthPlace,
        latitude: initial.latitude,
        longitude: initial.longitude,
        timezoneOffsetHours: initial.timezoneOffsetHours,
        timezoneIana: initial.timezoneIana,
        goalsText: initial.currentGoals.join('\n'),
      });
    }
  }, [initial, defaultFullName]);

  const handleCityPreset = (label: string) => {
    const city = CITY_PRESETS.find((c) => c.label === label);
    if (!city) return;
    setForm((f) => ({
      ...f,
      birthPlace: city.label,
      latitude: city.lat,
      longitude: city.lon,
      timezoneOffsetHours: city.tz,
      timezoneIana: city.iana,
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice('');
    setError('');
    try {
      const y = Number(form.year);
      const m = Number(form.month);
      const d = Number(form.day);
      const hour = Number(form.hour);
      const minute = Number(form.minute);
      const latitude = Number(form.latitude);
      const longitude = Number(form.longitude);
      const timezoneOffsetHours = Number(form.timezoneOffsetHours);
      const validation = validateBirthInput({
        inputType: form.inputType,
        year: y,
        month: m,
        day: d,
        hour,
        minute,
        isLunarLeapMonth: form.isLunarLeapMonth,
        latitude,
        longitude,
        timezoneOffsetHours,
      });
      if (!validation.valid) {
        setError(isVi ? validation.errorVi || 'Dữ liệu ngày giờ sinh không hợp lệ.' : validation.errorEn || 'Invalid birth details.');
        return;
      }
      const saveRes = await onSave({
        label: form.label,
        fullName: form.fullName.trim(),
        inputType: form.inputType,
        year: y,
        month: m,
        day: d,
        hour,
        minute,
        isLunarLeapMonth: form.isLunarLeapMonth,
        timeCertainty: form.timeCertainty,
        genderConvention: form.genderConvention,
        birthPlace: form.birthPlace,
        latitude,
        longitude,
        timezoneOffsetHours,
        timezoneIana: form.timezoneIana,
        currentGoals: form.goalsText
          .split('\n')
          .map((x) => x.trim())
          .filter(Boolean)
          .slice(0, 10),
      });
      const syncStatus = saveRes?.syncStatus;
      setNotice(
        syncStatus === 'local-consent-needed'
          ? isVi
            ? 'Đã lưu bền vững trên thiết bị & mở khóa toàn bộ chuyên mục. Bật đồng ý trong Cài đặt nếu muốn đồng bộ tài khoản.'
            : 'Saved on this device & unlocked all charts. Enable consent in Settings to sync to cloud.'
          : syncStatus === 'local-offline'
            ? isVi
              ? 'Đã lưu trên thiết bị & tính toán lại toàn bộ lá số (sẽ tự đồng bộ khi có mạng).'
              : 'Saved on device & recalculated all charts (will sync when online).'
            : isVi
              ? 'Đã lưu bền vững & đồng bộ toàn bộ lá số Đông – Tây.'
              : 'Saved and synchronized across all Eastern & Western charts.'
      );
      if (returnScreen && returnScreen !== 'birth-input' && onNavigate) {
        if (autoReturnTimerRef.current !== null) {
          window.clearTimeout(autoReturnTimerRef.current);
        }
        autoReturnTimerRef.current = window.setTimeout(() => {
          onNavigate(returnScreen);
        }, 650);
      }
    } catch (err) {
      setError((err as Error).message || (isVi ? 'Không thể lưu dữ liệu. Vui lòng kiểm tra lại.' : 'Failed to save birth profile.'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow={isVi ? 'Đầu vào tính toán thiên văn' : 'Astronomical Inputs'}
        title={isVi ? 'Nhập dữ liệu sinh' : 'Birth Data Entry'}
        subtitle={
          isVi
            ? 'Hỗ trợ lịch Dương / lịch Âm (có xử lý tháng nhuận), múi giờ IANA và cảnh báo độ chắc chắn giờ sinh.'
            : 'Supports Solar/Lunar calendars (leap months), IANA timezones, and birth-time certainty alerts.'
        }
        epistemic="VERIFIED"
        lang={lang}
      />

      <Panel>
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="bi-fullname" className="mb-1.5 block text-xs text-slate-300">{isVi ? 'Họ và tên (dùng cho Thần số học)' : 'Full name'}</label>
              <input
                id="bi-fullname"
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 text-sm text-[#F5F2EA] focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="bi-gender" className="mb-1.5 block text-xs text-slate-300">{isVi ? 'Quy ước trường phái (Âm/Dương nam nữ)' : 'School gender convention'}</label>
              <select
                id="bi-gender"
                value={form.genderConvention}
                onChange={(e) => setForm({ ...form, genderConvention: e.target.value as 'male' | 'female' })}
                className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 text-sm text-[#F5F2EA] focus:border-[#D4AF37] focus:outline-none"
              >
                <option value="male">{isVi ? 'Nam (quy ước cổ điển)' : 'Male (classical convention)'}</option>
                <option value="female">{isVi ? 'Nữ (quy ước cổ điển)' : 'Female (classical convention)'}</option>
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="bi-cal" className="mb-1.5 block text-xs text-slate-300">{isVi ? 'Loại lịch nhập' : 'Calendar'}</label>
              <select
                id="bi-cal"
                value={form.inputType}
                onChange={(e) => setForm({ ...form, inputType: e.target.value as 'solar' | 'lunar' })}
                className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 text-sm text-[#F5F2EA]"
              >
                <option value="solar">{isVi ? 'Dương lịch' : 'Solar (Gregorian)'}</option>
                <option value="lunar">{isVi ? 'Âm lịch Việt Nam' : 'Lunar (Vietnamese)'}</option>
              </select>
            </div>
            <div>
              <label htmlFor="bi-day" className="mb-1.5 block text-xs text-slate-300">{isVi ? 'Ngày' : 'Day'}</label>
              <input id="bi-day" type="number" required min={1} max={31} placeholder="16" value={form.day} onChange={(e) => setForm({ ...form, day: e.target.value ? Number(e.target.value) : '' })} className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 font-mono text-sm text-[#F5F2EA]" />
            </div>
            <div>
              <label htmlFor="bi-month" className="mb-1.5 block text-xs text-slate-300">{isVi ? 'Tháng' : 'Month'}</label>
              <input id="bi-month" type="number" required min={1} max={12} placeholder="08" value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value ? Number(e.target.value) : '' })} className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 font-mono text-sm text-[#F5F2EA]" />
            </div>
            <div>
              <label htmlFor="bi-year" className="mb-1.5 block text-xs text-slate-300">{isVi ? 'Năm (1900–2100)' : 'Year'}</label>
              <input id="bi-year" type="number" required min={1900} max={2100} placeholder="1995" value={form.year} onChange={(e) => setForm({ ...form, year: e.target.value ? Number(e.target.value) : '' })} className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 font-mono text-sm text-[#F5F2EA]" />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="bi-hour" className="mb-1.5 block text-xs text-slate-300">{isVi ? 'Giờ (0–23)' : 'Hour (0–23)'}</label>
              <input id="bi-hour" type="number" min={0} max={23} value={form.hour} onChange={(e) => setForm({ ...form, hour: Number(e.target.value) })} className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 font-mono text-sm text-[#F5F2EA]" />
            </div>
            <div>
              <label htmlFor="bi-min" className="mb-1.5 block text-xs text-slate-300">{isVi ? 'Phút (0–59)' : 'Minute'}</label>
              <input id="bi-min" type="number" min={0} max={59} value={form.minute} onChange={(e) => setForm({ ...form, minute: Number(e.target.value) })} className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 font-mono text-sm text-[#F5F2EA]" />
            </div>
            <div>
              <label htmlFor="bi-cert" className="mb-1.5 block text-xs text-slate-300">{isVi ? 'Độ chắc chắn giờ sinh' : 'Time certainty'}</label>
              <select
                id="bi-cert"
                value={form.timeCertainty}
                onChange={(e) => setForm({ ...form, timeCertainty: e.target.value as BirthProfile['timeCertainty'] })}
                className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 text-sm text-[#F5F2EA]"
              >
                <option value="exact">{isVi ? 'Chính xác (có giấy khai sinh)' : 'Exact (birth record)'}</option>
                <option value="approximate">{isVi ? 'Ước chừng (± 30–60 phút)' : 'Approximate (± 30–60 min)'}</option>
                <option value="unknown">{isVi ? 'Không rõ giờ sinh' : 'Unknown birth time'}</option>
              </select>
            </div>
          </div>

          {form.inputType === 'lunar' && (
            <label className="inline-flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={form.isLunarLeapMonth}
                onChange={(e) => setForm({ ...form, isLunarLeapMonth: e.target.checked })}
                className="h-4 w-4 accent-[#D4AF37]"
              />
              {isVi ? 'Tháng nhuận âm lịch' : 'Lunar leap month'}
            </label>
          )}

          {form.timeCertainty !== 'exact' && (
            <p className="rounded-xl border border-amber-400/35 bg-amber-950/30 p-3 text-xs text-amber-200">
              {isVi
                ? 'Lưu ý: Khi giờ sinh chưa chắc chắn chính xác, Cung Mọc (Ascendant), Trụ Giờ (Bát Tự) và an cung Mệnh/Thân (Tử Vi) sẽ có cảnh báo độ bất định cao.'
                : 'Note: Uncertain birth times carry high uncertainty for Ascendant, Hour Pillar, and Tu Vi Mệnh/Thân palaces.'}
            </p>
          )}

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label htmlFor="bi-city" className="mb-1.5 block text-xs text-slate-300">{isVi ? 'Chọn nhanh nơi sinh (tọa độ & múi giờ)' : 'City preset'}</label>
              <select
                id="bi-city"
                value={CITY_PRESETS.some((c) => c.label === form.birthPlace) ? form.birthPlace : ''}
                onChange={(e) => handleCityPreset(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 text-sm text-[#F5F2EA]"
              >
                <option value="">{form.birthPlace}</option>
                {CITY_PRESETS.map((c) => (
                  <option key={c.label} value={c.label}>{c.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="bi-lat" className="mb-1.5 block text-xs text-slate-300">{isVi ? 'Vĩ độ (°)' : 'Latitude'}</label>
              <input id="bi-lat" type="number" step="0.0001" value={form.latitude} onChange={(e) => setForm({ ...form, latitude: Number(e.target.value) })} className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 font-mono text-sm text-[#F5F2EA]" />
            </div>
            <div>
              <label htmlFor="bi-tz" className="mb-1.5 block text-xs text-slate-300">UTC Offset</label>
              <input id="bi-tz" type="number" step="0.5" min={-12} max={14} value={form.timezoneOffsetHours} onChange={(e) => setForm({ ...form, timezoneOffsetHours: Number(e.target.value) })} className="min-h-[44px] w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] px-3.5 font-mono text-sm text-[#F5F2EA]" />
            </div>
          </div>

          <div>
            <label htmlFor="bi-goals" className="mb-1.5 block text-xs text-slate-300">
              {isVi ? 'Mục tiêu hiện tại (mỗi dòng 1 mục tiêu — dùng cho Hội đồng AI & tổng hợp)' : 'Current goals (one per line)'}
            </label>
            <textarea
              id="bi-goals"
              rows={3}
              value={form.goalsText}
              onChange={(e) => setForm({ ...form, goalsText: e.target.value })}
              className="w-full rounded-xl border border-[#F5F2EA]/15 bg-[#060913] p-3.5 text-sm text-[#F5F2EA] focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#D4AF37] px-6 text-sm font-semibold text-[#060913] transition hover:bg-[#E5C76B] disabled:opacity-60 cursor-pointer"
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              <span>{saving ? (isVi ? 'Đang tính toán…' : 'Calculating…') : (isVi ? 'Lưu & Tính toán lại' : 'Save & Recalculate')}</span>
            </button>
            {error && <span role="alert" className="text-xs text-rose-300">{error}</span>}
            {notice && (
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="text-emerald-300">{notice}</span>
                {onNavigate && (
                  <>
                    {returnScreen && returnScreen !== 'birth-input' ? (
                      <button
                        type="button"
                        onClick={() => onNavigate(returnScreen)}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/20 cursor-pointer"
                      >
                        <span>
                          {isVi
                            ? `Quay lại ${NAV_LABELS[returnScreen][lang]}`
                            : `Back to ${NAV_LABELS[returnScreen][lang]}`}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onNavigate('dashboard')}
                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#D4AF37]/40 bg-[#D4AF37]/10 px-3 font-medium text-[#E5C76B] transition hover:bg-[#D4AF37]/20 cursor-pointer"
                      >
                        <span>{isVi ? 'Mở Tổng quan' : 'Open Dashboard'}</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigate('birth-chart')}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#F5F2EA]/15 px-3 font-medium text-[#F5F2EA] transition hover:border-[#D4AF37]/40 hover:text-[#E5C76B] cursor-pointer"
                    >
                      <span>{isVi ? 'Biểu đồ & Graph' : 'Birth Chart Graph'}</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </form>
      </Panel>
    </div>
  );
}

export function BirthChartGraphScreen({
  lang,
  birth,
  batTu,
  tuVi,
  natal,
  numerology,
  bigFive,
  behavior,
  predictions,
}: {
  lang: Language;
  birth: BirthProfile;
  batTu: BatTuChart;
  tuVi: TuViChart;
  natal: NatalChart;
  numerology: NumerologyReport;
  bigFive: BigFiveScores | null;
  behavior: BehaviorProfile | null;
  predictions: PredictionRecord[];
}) {
  const isVi = lang === 'vi';
  const graph = buildKnowledgeGraph({
    userName: birth.fullName,
    birth,
    batTu,
    tuVi,
    natal,
    numerology,
    bigFive,
    behavior,
    predictions,
  });

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Destiny Knowledge Graph · Natal Chart"
        title={isVi ? 'Biểu đồ sinh & Mạng lưới tri thức' : 'Birth Chart & Knowledge Graph'}
        subtitle={
          isVi
            ? 'Kết nối trực quan giữa dữ liệu sinh, quy tắc huyền học, tâm lý, hành vi và kết quả kiểm chứng thực tế.'
            : 'Visual connections linking birth inputs, symbolic rules, psychology, behavior, and verified outcomes.'
        }
        epistemic="SYMBOLIC"
        lang={lang}
      />

      <div className="grid gap-6 xl:grid-cols-12">
        <Panel className="xl:col-span-5">
          <h2 className="mb-3 font-display text-2xl font-semibold text-[#F5F2EA]">
            {isVi ? 'Vòng tròn Hoàng đạo (Tropical)' : 'Tropical Natal Wheel'}
          </h2>
          <NatalWheelSVG chart={natal} />
        </Panel>
        <Panel className="xl:col-span-7">
          <h2 className="mb-3 font-display text-2xl font-semibold text-[#F5F2EA]">
            Destiny Knowledge Graph
          </h2>
          <p className="mb-4 text-xs text-slate-400">
            {isVi ? 'Nhấn vào từng nút để xem lớp tri thức và nguồn gốc dữ liệu.' : 'Select any node to inspect its epistemic class and detail.'}
          </p>
          <KnowledgeGraphSVG nodes={graph.nodes} edges={graph.edges} />
        </Panel>
      </div>

      <Panel>
        <h2 className="mb-4 font-display text-2xl font-semibold text-[#F5F2EA]">
          {isVi ? 'Nguồn tri thức & Giới hạn trường phái' : 'Documented Rule Sources'}
        </h2>
        <div className="divide-y divide-[#F5F2EA]/10">
          {KNOWLEDGE_SOURCES.map((s) => (
            <div key={s.id} className="py-3.5 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium text-[#F5F2EA]">{s.name}</span>
                <span className="text-slate-500">·</span>
                <span className="text-xs text-slate-400">{s.school}</span>
                <span className="text-slate-500">·</span>
                <EpistemicText kind={s.epistemicClass} lang={lang} />
              </div>
              <p className="mt-1 text-xs text-slate-300">{s.description}</p>
              <p className="mt-0.5 text-xs text-slate-500">{isVi ? 'Giới hạn: ' : 'Limit: '}{s.limitations}</p>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

export function SynthesisScreen({
  lang,
  categories,
}: {
  lang: Language;
  categories: LifeCategoryReport[];
}) {
  const isVi = lang === 'vi';
  const [openId, setOpenId] = useState<string>(categories[0]?.id ?? 'ban-menh');

  return (
    <div className="space-y-6">
      <SectionHeader
        eyebrow="Omni Destiny Fusion (ODF) · 5 Layers"
        title={isVi ? 'Bản mệnh tổng hợp · 12 Chuyên mục' : 'Synthesis · 12 Life Categories'}
        subtitle={
          isVi
            ? 'Mỗi chuyên mục phân tách rõ nguồn đầu vào, phương pháp, điểm mạnh, rủi ro, giả định, mức bất định và hành động.'
            : 'Every life domain separates inputs, methods, strengths, risks, assumptions, uncertainty, and actions.'
        }
        lang={lang}
      />

      <div className="space-y-3">
        {categories.map((cat) => {
          const isOpen = openId === cat.id;
          return (
            <div
              key={cat.id}
              className="rounded-2xl border border-[#F5F2EA]/10 bg-[#0A1020]/90 overflow-hidden"
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => setOpenId(isOpen ? '' : cat.id)}
                className="flex min-h-[60px] w-full items-center justify-between gap-4 px-5 py-4 text-left transition hover:bg-[#0F172A]/60 cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="font-mono tabular-nums text-[#E5C76B]">
                      {String(cat.index).padStart(2, '0')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <EpistemicText kind={cat.epistemicClass} lang={lang} />
                    <span aria-hidden="true">·</span>
                    <span>
                      {isVi ? 'Bất định: ' : 'Uncertainty: '}{cat.uncertaintyLevel}
                    </span>
                  </div>
                  <p className="mt-1 font-display text-xl font-semibold text-[#F5F2EA]">
                    {isVi ? cat.titleVi : cat.titleEn}
                  </p>
                </div>
                {isOpen ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-[#D4AF37]" aria-hidden="true" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                )}
              </button>

              {isOpen && (
                <div className="space-y-4 border-t border-[#F5F2EA]/10 px-5 py-5 text-sm">
                  <p className="font-medium text-[#F5F2EA]">{cat.overview}</p>
                  <p className="leading-relaxed text-slate-300">{cat.detailedAnalysis}</p>

                  <div className="grid gap-4 pt-2 sm:grid-cols-2 lg:grid-cols-3 text-xs">
                    <div>
                      <p className="font-semibold text-[#E5C76B]">{isVi ? 'Điểm mạnh' : 'Strengths'}</p>
                      <ul className="mt-1 space-y-1 text-slate-300">
                        {cat.strengths.map((x, i) => <li key={i}>• {x}</li>)}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold text-amber-300">{isVi ? 'Hạn chế & Rủi ro' : 'Limitations & Risks'}</p>
                      <ul className="mt-1 space-y-1 text-slate-300">
                        {cat.limitations.concat(cat.risks).map((x, i) => <li key={i}>• {x}</li>)}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold text-emerald-300">{isVi ? 'Khuyến nghị hành động' : 'Recommended Actions'}</p>
                      <ul className="mt-1 space-y-1 text-slate-300">
                        {cat.actionRecommendations.map((x, i) => <li key={i}>• {x}</li>)}
                      </ul>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 border-t border-[#F5F2EA]/5 pt-3 text-[11px] text-slate-400">
                    <span>{isVi ? 'Phương pháp: ' : 'Methods: '}{cat.methodsUsed.join(', ')}</span>
                    <span aria-hidden="true">·</span>
                    <span>{isVi ? 'Giả định: ' : 'Assumptions: '}{cat.assumptions.join('; ')}</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
