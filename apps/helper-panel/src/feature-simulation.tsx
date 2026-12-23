import { useEffect, useRef, useState } from 'react';
import { api, type FeatureConfig } from './api';
import { helperLocale, helperT as t } from './i18n';
import './feature-simulation.css';
import { featureDemo } from './feature-demo';
import { isOutsideDialog } from './dialog-dismiss';
import { ProtectionChatDemo, joinSimulationText, raidSimulationText, scamSimulationText, spamSimulationText } from './antispam-simulation';
import { ModerationDemo } from './moderation-demo';
import moderationCopy from './moderation-copy.json';
import auditCopy from './audit-copy.json';
import { WelcomeDemo } from './welcome-demo';
import welcomeCopy from './welcome-demo-copy.json';
import { TicketsDemo } from './tickets-demo';
import ticketsCopy from './tickets-copy.json';
import { RolePanelDemo } from './role-panel-demo';
import rolePanelCopy from './role-panel-copy.json';
import { FeatureChatDemo } from './feature-chat-demo';
import { featureDemoScript } from './feature-layouts';
import { settingsIssuesText, type SettingsNames } from './settings-error';

type Simulation = Awaited<ReturnType<typeof api.testFeature>>;
export type SimulationDraft = {
  guildId: string;
  key: string;
  label: string;
  config: FeatureConfig;
  enabled: boolean;
  visualDemo?: boolean;
  names: SettingsNames;
};

// Mount only for the current guild/feature. Closing or navigating unmounts this
// component, aborts the read-only simulation and discards any late response.
export function FeatureSimulation({ draft, onClose }: {
  draft: SimulationDraft;
  onClose: () => void;
}) {
  const label = t(`helper.feature.${draft.key}.label`, draft.label);
  const dialog = useRef<HTMLDialogElement>(null);
  const backdropPress = useRef(false);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<Simulation | null>(null);
  const [failed, setFailed] = useState(false);
  const [animationFailed, setAnimationFailed] = useState(false);
  const locale = helperLocale();
  const spam = draft.key === 'protection.antispam';
  const scam = draft.key === 'protection.antiscam' && draft.visualDemo === true;
  const raid = draft.key === 'protection.anti_raid' && draft.visualDemo === true;
  const join = draft.key === 'protection.join_gate' && draft.visualDemo === true;
  const moderation = draft.key === 'management.moderation' && draft.visualDemo === true;
  const audit = draft.key === 'management.audit' && draft.visualDemo === true;
  const welcome = draft.key === 'support.welcome' && draft.visualDemo === true;
  const tickets = draft.key === 'support.tickets' && draft.visualDemo === true;
  const roles = draft.key === 'community.role_panels' && draft.visualDemo === true;
  const chatScript = draft.visualDemo === true ? featureDemoScript(draft.key, locale) : null;
  const protectionDemo = spam || scam || raid || join || moderation || audit || welcome || tickets || roles || Boolean(chatScript);
  const copy = spamSimulationText();
  const demo = protectionDemo ? null : featureDemo(draft.key, locale);
  const media = demo ? `${import.meta.env.BASE_URL}feature-demos/${demo.asset}` : '';

  useEffect(() => {
    const trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.current?.showModal();
    return () => {
      if (trigger?.isConnected) trigger.focus();
    };
  }, []);

  useEffect(() => {
    if (protectionDemo) return;
    const controller = new AbortController();
    let active = true;
    setResult(null);
    setFailed(false);
    const timeout = window.setTimeout(() => {
      if (active) { setFailed(true); controller.abort(); }
    }, 20_000);
    void api.testFeature(draft.key, draft.config, { signal: controller.signal }).then(next => {
      if (!active || controller.signal.aborted) return;
      if (next.key !== draft.key || !next.result || !Array.isArray(next.result.issues) || !Array.isArray(next.result.effects)) {
        throw new Error('simulation_contract_mismatch');
      }
      setResult(next);
    }).catch(() => {
      if (active && !controller.signal.aborted) setFailed(true);
    }).finally(() => window.clearTimeout(timeout));
    return () => { active = false; window.clearTimeout(timeout); controller.abort(); };
  }, [draft, attempt, protectionDemo]);

  const errors = result?.result.issues.filter(issue => issue.severity === 'error') ?? [];
  return <dialog ref={dialog} className={protectionDemo ? 'feature-simulation spam-simulation' : 'feature-simulation'} aria-labelledby="simulation-title"
    aria-describedby="simulation-safety" onCancel={event => { event.preventDefault(); onClose(); }}
    onPointerDown={event => {
      // Native dialog backdrop events target the dialog itself, as do clicks
      // on its padding. Geometry distinguishes them; remember where a gesture
      // began so dragging text/the scrollbar outside cannot dismiss the form.
      backdropPress.current = event.isPrimary && event.button === 0
        && event.target === event.currentTarget
        && isOutsideDialog(event.currentTarget.getBoundingClientRect(), event);
    }}
    onPointerCancel={() => { backdropPress.current = false; }}
    onClick={event => {
      const beganOutside = backdropPress.current;
      backdropPress.current = false;
      if (beganOutside && event.target === event.currentTarget
        && isOutsideDialog(event.currentTarget.getBoundingClientRect(), event)) onClose();
    }}>
    <header className="feature-simulation__header">
      <div>{!protectionDemo && <small className="eyebrow">{t('helper.demoEyebrow', 'SAFE DEMONSTRATION')}</small>}
        <h2 id="simulation-title">{spam ? copy.title : label}</h2></div>
      <button type="button" className="secondary" autoFocus onClick={onClose}>{protectionDemo ? copy.close : t('helper.demoClose', 'Close demonstration')}</button>
    </header>
    <p id="simulation-safety">{chatScript ? chatScript.safety : roles ? rolePanelCopy[locale].safety : tickets ? ticketsCopy[locale].safety : welcome ? welcomeCopy[locale].safety : audit ? auditCopy[locale].safety : moderation ? moderationCopy[locale].safety : join ? joinSimulationText().safety : raid ? raidSimulationText().safety : scam ? scamSimulationText().safety : spam ? copy.safety : t('helper.demoSafety', 'This demonstration does not send messages or change your server. Editor changes are saved separately and automatically.')}</p>
    {chatScript ? <FeatureChatDemo featureKey={draft.key} /> : roles ? <RolePanelDemo /> : tickets ? <TicketsDemo /> : welcome ? <WelcomeDemo /> : moderation ? <ModerationDemo /> : protectionDemo ? <ProtectionChatDemo kind={audit ? 'audit' : join ? 'join' : raid ? 'raid' : scam ? 'scam' : 'spam'} /> : <>
    {demo && <section className="feature-simulation__example" aria-labelledby="simulation-example">
      <h3 id="simulation-example">{demo.title}</h3>
      <p>{demo.example}</p>
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcSet={`${media}.png`} type="image/png" />
        <img className="feature-simulation__animation" src={`${media}.gif`} alt={demo.title}
          aria-describedby="simulation-transcript" onError={() => setAnimationFailed(true)} />
      </picture>
      {animationFailed && <p role="alert">{t('helper.demoAnimationError', 'The animation could not load. You can still read the steps below and retry by reopening the demonstration.')}</p>}
      <div id="simulation-transcript" className="feature-simulation__steps">
        {demo.steps.map(step => <p key={step}>{step}</p>)}
      </div>
    </section>}
    <section className="feature-simulation__validation" aria-labelledby="simulation-validation" aria-busy={!result && !failed}>
      <h3 id="simulation-validation">{t('helper.demoValidation', 'Check of your current draft')}</h3>
      {!draft.enabled && <p>{t('helper.demoDisabled', 'This feature is disabled in the editor. The demonstration does not enable it.')}</p>}
      {failed ? <><p role="alert">{t('helper.demoCheckError', 'Could not validate the current draft with the API. The example animation is not a successful validation.')}</p>
        <button type="button" className="secondary" onClick={() => setAttempt(value => value + 1)}>{t('helper.demoRetry', 'Retry validation')}</button></>
        : !result ? <p role="status">{t('helper.demoChecking', 'Validating the current draft…')}</p>
        : <>
          <p role="status">{errors.length ? t('helper.demoInvalid', 'These settings need changes before the feature can run.')
            : result.result.would_apply ? t('helper.demoValid', 'The API validated these settings. The simulation did not send messages or change the server.')
            : t('helper.demoNoAction', 'The API simulation reports no action for this draft.')}</p>
          {result.result.issues.length > 0 && <ul>{result.result.issues.map((issue, index) => <li key={index}>{settingsIssuesText([issue], draft.names)}</li>)}</ul>}
          <details><summary>{t('helper.demoTechnical', 'Technical simulation details')}</summary>
            <ul>{result.result.effects.map((effect, index) => <li key={index}>{effect}</li>)}</ul>
            {result.decision && <p>{result.decision.reason}</p>}
          </details>
        </>}
    </section>
    </>}
  </dialog>;
}
