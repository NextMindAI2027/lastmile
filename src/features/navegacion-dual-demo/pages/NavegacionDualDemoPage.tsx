import { useEffect, useState } from 'react';
import type { NavegacionDualPin, NavegacionDualTab } from '../models/navegacion-dual-demo.model';
import { EXPLORE_PINS, HOME_PINS } from '../utils/navegacion-dual-demo.data';
import './navegacion-dual-demo.css';

type PinCardProps = {
  pin: NavegacionDualPin;
  rank?: number;
};

function PinCard({ pin, rank }: PinCardProps) {
  return (
    <article className="pin" tabIndex={0}>
      <button type="button" className="save" aria-label={`Guardar ${pin.title}`}>
        Guardar
      </button>
      <div className="img" style={{ height: pin.height, background: pin.color }}>
        {pin.category}
      </div>
      <div className="meta">
        {rank !== undefined && <span className="rank">{rank}</span>}
        {pin.title}
      </div>
      <div className="cat">{pin.category}</div>
    </article>
  );
}

export default function NavegacionDualDemoPage() {
  const [activeTab, setActiveTab] = useState<NavegacionDualTab>('home');

  useEffect(() => {
    document.documentElement.classList.add('navegacion-dual-demo-page');
    document.body.classList.add('navegacion-dual-demo-page');

    return () => {
      document.documentElement.classList.remove('navegacion-dual-demo-page');
      document.body.classList.remove('navegacion-dual-demo-page');
    };
  }, []);

  return (
    <div className="container navegacion-dual-demo-page-root">
      <div className="tabs" role="tablist" aria-label="Navegación dual">
        <button
          type="button"
          className={`tab${activeTab === 'home' ? ' active' : ''}`}
          id="tab-home"
          role="tab"
          aria-selected={activeTab === 'home'}
          aria-controls="panel-home"
          onClick={() => setActiveTab('home')}
        >
          Inicio
        </button>
        <button
          type="button"
          className={`tab${activeTab === 'explore' ? ' active' : ''}`}
          id="tab-explore"
          role="tab"
          aria-selected={activeTab === 'explore'}
          aria-controls="panel-explore"
          onClick={() => setActiveTab('explore')}
        >
          Explorar
        </button>
      </div>

      <div
        className={`panel${activeTab === 'home' ? ' show' : ''}`}
        id="panel-home"
        role="tabpanel"
        aria-labelledby="tab-home"
        hidden={activeTab !== 'home'}
      >
        <div className="subtitle">
          Feed personalizado según tus intereses
          <span className="chip recetas">Recetas</span>
          <span className="chip decor">Decoración</span>
          <span className="chip jardin">Jardinería</span>
        </div>
        <div className="masonry" id="masonry-home">
          {HOME_PINS.map(pin => (
            <PinCard pin={pin} key={pin.id} />
          ))}
        </div>
      </div>

      <div
        className={`panel${activeTab === 'explore' ? ' show' : ''}`}
        id="panel-explore"
        role="tabpanel"
        aria-labelledby="tab-explore"
        hidden={activeTab !== 'explore'}
      >
        <div className="subtitle">Tendencias en tu región hoy</div>
        <div className="masonry" id="masonry-explore">
          {EXPLORE_PINS.map((pin, index) => (
            <PinCard pin={pin} rank={index + 1} key={pin.id} />
          ))}
        </div>
      </div>
    </div>
  );
}
