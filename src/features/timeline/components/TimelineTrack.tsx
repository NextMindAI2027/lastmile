import { Fragment, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import type {
  TimeLineViewModel,
  TimelineDynamicEventView,
  TimelineStageView,
  TimelineTransitionView,
} from '../models/timeline.model';

type TimelineTrackProps = {
  viewModel: TimeLineViewModel;
  onStageClick: (stage: string) => void;
};

function Duration({ label }: { label: string | null }) {
  if (!label) return null;
  return (
    <>
      <span className="separator">|</span>
      <span className="timeline-duration">⏱ {label}</span>
    </>
  );
}

function Observation({ value }: { value: string }) {
  return (
    <div className="timeline-observation">
      <span className="timeline-observation-label">Observación</span>
      <p>{value}</p>
    </div>
  );
}

function TransitionHistory({ transitions }: { transitions: TimelineTransitionView[] }) {
  if (!transitions.length) return null;
  return (
    <div className="timeline-transitions">
      <span className="timeline-transitions-label">Transiciones registradas</span>
      {transitions.map(transition => (
        <div className="timeline-transition" key={transition.id}>
          <div className="timeline-transition-meta">
            <span className="date">{transition.dateLabel}</span>
            <span className="separator">|</span>
            <span>{transition.transitionLabel}</span>
            <Duration label={transition.durationLabel} />
          </div>
          {transition.observation ? <p>{transition.observation}</p> : null}
        </div>
      ))}
    </div>
  );
}

function StageItem({ stage, onStageClick }: { stage: TimelineStageView; onStageClick: (stage: string) => void }) {
  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    event.preventDefault();
    onStageClick(stage.key);
  };

  return (
    <div className={`timeline-item ${stage.state}`}>
      <div className={`timeline-node ${stage.state}`}>
        <span aria-hidden="true">{stage.icon}</span>
      </div>
      <div
        className="timeline-content"
        data-stage={stage.key}
        role="button"
        tabIndex={0}
        onClick={() => onStageClick(stage.key)}
        onKeyDown={handleKeyDown}
      >
        <div className="timeline-content-header">
          <div className="timeline-title">
            <span className="emoji" aria-hidden="true">{stage.icon}</span>
            <span>{stage.label}</span>
          </div>
          <span className={`timeline-status ${stage.state}`}>{stage.statusLabel}</span>
        </div>
        <div className="timeline-meta">
          <span className="date">{stage.dateLabel}</span>
          <span className="separator">|</span>
          <span>{stage.transitionLabel || 'No registrado'}</span>
          <Duration label={stage.durationLabel} />
        </div>
        {stage.pickupDeliveryLabel ? (
          <div className="timeline-duration-note">
            <span className="info-label">Recogida → entrega:</span>
            <span className="info-value">{stage.pickupDeliveryLabel}</span>
          </div>
        ) : null}
        {stage.showLateNote ? (
          <div className="timeline-late-note" role="status">No se cumplió con la hora deseada.</div>
        ) : null}
        <div className="timeline-description">{stage.description}</div>
        {stage.observation ? <Observation value={stage.observation} /> : null}
        <TransitionHistory transitions={stage.transitions} />
        {stage.suggestedDeliveryLabel ? (
          <div className="active-info">
            <span className="info-label">Entrega estimada:</span>
            <span className="info-value">{stage.suggestedDeliveryLabel}</span>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function DynamicEventItem({
  event,
  onStageClick,
}: {
  event: TimelineDynamicEventView;
  onStageClick: (stage: string) => void;
}) {
  const handleKeyDown = (keyboardEvent: ReactKeyboardEvent<HTMLDivElement>) => {
    if (keyboardEvent.key !== 'Enter' && keyboardEvent.key !== ' ') return;
    keyboardEvent.preventDefault();
    onStageClick(event.status);
  };

  return (
    <div className={`timeline-item ${event.state} ${event.tone}`}>
      <div className={`timeline-node ${event.state} ${event.tone}`}>
        <span aria-hidden="true">{event.icon}</span>
      </div>
      <div
        className="timeline-content"
        data-stage={event.status}
        data-status={event.status}
        role="button"
        tabIndex={0}
        onClick={() => onStageClick(event.status)}
        onKeyDown={handleKeyDown}
      >
        <div className="timeline-content-header">
          <div className="timeline-title">
            <span className="emoji" aria-hidden="true">{event.icon}</span>
            <span>{event.title}</span>
          </div>
          <span className={`timeline-status ${event.state} ${event.tone}`}>{event.statusLabel}</span>
        </div>
        <div className="timeline-meta">
          <span className="date">{event.dateLabel}</span>
          <span className="separator">|</span>
          <span>{event.transitionLabel}</span>
          <Duration label={event.durationLabel} />
        </div>
        <div className="timeline-description">{event.description}</div>
        {event.observation ? <Observation value={event.observation} /> : null}
      </div>
    </div>
  );
}

export default function TimelineTrack({ viewModel, onStageClick }: TimelineTrackProps) {
  return (
    <div className="timeline" id="timelineTrack">
      {!viewModel.hasEvents ? (
        <div className="timeline-empty">Este envío todavía no tiene transiciones de estado registradas.</div>
      ) : null}
      {viewModel.stages.map((stage, index) => (
        <Fragment key={stage.key}>
          <StageItem stage={stage} onStageClick={onStageClick} />
          {index === 4
            ? viewModel.dynamicEvents.map(event => (
              <DynamicEventItem key={event.id} event={event} onStageClick={onStageClick} />
            ))
            : null}
        </Fragment>
      ))}
    </div>
  );
}
