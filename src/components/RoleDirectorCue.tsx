import { useState } from 'react';
import { Badge } from './Badge';
import { Modal } from './Modal';
import { usePortal } from '../context/PortalContext';
import { RBAC_GATES, SYSTEM_PLAYERS } from '../data/lifecycleGovernance';
import { PortalRole } from '../types/portal';

export interface DirectorCueAction {
  id: string;
  label: string;
  statusText: string;
  urgent?: boolean;
  done?: boolean;
  onClick: () => void;
}

interface RoleDirectorCueProps {
  role: PortalRole;
  activeEpisodeLabel: string;
  actions: DirectorCueAction[];
}

export function RoleDirectorCue({ role, activeEpisodeLabel, actions }: RoleDirectorCueProps) {
  const { rbacMatrix } = usePortal();
  const [charterOpen, setCharterOpen] = useState(false);

  const playerSpec = SYSTEM_PLAYERS.find((p) => p.role === role);
  if (!playerSpec) return null;

  const activeGates = RBAC_GATES.filter((gate) => Boolean(rbacMatrix[role]?.[gate.id]));
  const restrictedGates = RBAC_GATES.filter((gate) => !rbacMatrix[role]?.[gate.id]);

  return (
    <>
      <section
        aria-label="توجيه المهام وتسليم الأدوار في دورة النظام"
        className="print:hidden bg-light-surface-container-lowest border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex flex-wrap items-center gap-gutter-xs">
              <span className="font-label text-label-md text-light-primary">
                {activeEpisodeLabel}
              </span>
              <span className="text-light-outline-variant" aria-hidden="true">
                ·
              </span>
              <span className="font-mono text-body-sm text-light-on-surface-variant tabular-nums">
                {playerSpec.actorCode}
              </span>
            </div>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              يستلم من: <strong className="font-medium text-light-on-surface">{playerSpec.handoffFrom}</strong>
              <span className="mx-2 text-light-outline-variant" aria-hidden="true">
                ←
              </span>
              يسلّم إلى: <strong className="font-medium text-light-on-surface">{playerSpec.handoffTo}</strong>
            </p>
          </div>

          <button
            type="button"
            onClick={() => setCharterOpen(true)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-xs min-h-[44px] rounded border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface hover:bg-light-surface-container-low transition-colors duration-state-change whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px] text-light-primary" aria-hidden="true">
              verified_user
            </span>
            <span className="font-label text-label-md">ميثاق الدور والصلاحيات ({activeGates.length})</span>
          </button>
        </div>

        {actions.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-sm pt-gutter-xs border-t border-light-outline-variant">
            {actions.map((act) => (
              <button
                key={act.id}
                type="button"
                onClick={act.onClick}
                className={`text-right p-gutter-sm rounded border transition-colors duration-state-change flex items-center justify-between gap-gutter-sm ${
                  act.done
                    ? 'bg-success-container/35 border-success/35 text-light-on-surface hover:bg-success-container/50'
                    : act.urgent
                      ? 'bg-warning-container/35 border-warning/45 text-light-on-surface hover:bg-warning-container/55'
                      : 'bg-light-surface-container-low border-light-outline-variant text-light-on-surface hover:border-light-primary'
                }`}
              >
                <div className="flex flex-col min-w-0">
                  <span className="font-label text-label-md truncate">{act.label}</span>
                  <span
                    className={`font-body text-body-sm tabular-nums truncate ${
                      act.done
                        ? 'text-success'
                        : act.urgent
                          ? 'text-warning'
                          : 'text-light-on-surface-variant'
                    }`}
                  >
                    {act.statusText}
                  </span>
                </div>
                <span
                  className={`material-symbols-outlined text-[18px] shrink-0 ${
                    act.done
                      ? 'text-success'
                      : act.urgent
                        ? 'text-warning'
                        : 'text-light-primary'
                  }`}
                  aria-hidden="true"
                >
                  {act.done ? 'check_circle' : 'arrow_back'}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>

      <Modal
        open={charterOpen}
        onClose={() => setCharterOpen(false)}
        title={`ميثاق الدور الوظيفي: ${playerSpec.stageTitle}`}
        subtitle={`${playerSpec.actorName} (${playerSpec.actorCode}) — منظومة اللائحة 501`}
      >
        <div className="flex flex-col gap-gutter-md max-h-[75vh] overflow-y-auto">
          <div className="p-gutter-md rounded bg-light-surface-container-low border border-light-outline-variant">
            <span className="font-label text-label-md text-light-primary block mb-1">
              التكليف الرئيسي في دورة النظام
            </span>
            <p className="font-body text-body-md text-light-on-surface">{playerSpec.mandate}</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
            <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-success">المهام المخوّل بتنفيذها</span>
              <ul className="list-disc pr-5 flex flex-col gap-1 font-body text-body-sm text-light-on-surface">
                {playerSpec.primaryActions.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="p-gutter-md rounded border border-light-outline-variant bg-light-surface-container-lowest flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-light-error">القيود وحدود الصلاحية</span>
              <ul className="list-disc pr-5 flex flex-col gap-1 font-body text-body-sm text-light-on-surface-variant">
                {playerSpec.strictRestrictions.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>

          <div className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-light-on-surface">
              بوابات الصلاحيات التنفيذية (RBAC) لهذا الدور
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
              {activeGates.map((gate) => (
                <div
                  key={gate.id}
                  className="p-gutter-sm rounded bg-success-container/30 border border-success/30 flex items-center justify-between gap-gutter-xs"
                >
                  <span className="font-body text-body-sm text-light-on-surface">{gate.label}</span>
                  <Badge variant="success">مفعّلة</Badge>
                </div>
              ))}
              {restrictedGates.slice(0, 4).map((gate) => (
                <div
                  key={gate.id}
                  className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-gutter-xs"
                >
                  <span className="font-body text-body-sm text-light-on-surface-variant">
                    {gate.label}
                  </span>
                  <Badge variant="secondary">محظورة</Badge>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
            <span className="font-body text-body-sm text-light-on-surface-variant">
              تسلسل التسليم: {playerSpec.handoffFrom} ← {playerSpec.handoffTo}
            </span>
            <button
              type="button"
              onClick={() => setCharterOpen(false)}
              className="w-full sm:w-auto min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-light-primary text-light-on-primary font-label text-label-lg whitespace-nowrap"
            >
              إغلاق
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
}
