export default function SettingsMarkup() {
  return (
    <div className="settings-markup-wrapper">
<div className="bg-layer"></div>
  <div className="bg-grid"></div>
  <div className="blob b1"></div>
  <div className="blob b2"></div>

  <div className="app">
    <div className="main-area">
      <header className="header" id="header">
        <div className="header-left">
          <button className="back-btn" id="backBtn" style={{ display: 'none' }} aria-label="Volver">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6"/></svg>
          </button>
          <div className="header-title" id="headerTitle">Perfil</div>
        </div>
        <div className="header-right"></div>
      </header>

      
      <section className="view active" id="view-perfil">
        <div className="profile-hero" data-goto="info">
          <div className="avatar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
          </div>
          <div className="profile-info">
            <h2>Andrés Gómez</h2>
            <p>Conductor</p>
          </div>
          <div className="chev">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg>
          </div>
        </div>

        <div className="menu-list">
          <div className="menu-item" data-goto="historial">
            <div className="mi blue">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/></svg>
            </div>
            <div className="label">Historial de entregas</div>
            <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
          </div>
          <div className="menu-item" data-account-rates-action="open">
            <div className="mi orange">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2v20"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
            </div>
            <div>
              <div className="label">Tarifas</div>
              <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>Consulta las tarifas asignadas a tu cuenta</div>
            </div>
            <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
          </div>
          <div className="menu-item" data-goto="config">
            <div className="mi green">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>
            </div>
            <div className="label">Configuración</div>
            <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
          </div>
          <div className="menu-item" data-goto="ayuda">
            <div className="mi orange">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 1 1 5.8 1c0 2-3 2-3 4M12 17h.01"/></svg>
            </div>
            <div className="label">Ayuda</div>
            <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
          </div>
        </div>

        <button className="logout-btn" id="logoutBtn">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          Cerrar sesión
        </button>
      </section>

      
      <section className="view" id="view-info">
        <div className="info-header">
          <div className="info-avatar">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
            <div id="infoAvatarMount" className="info-avatar-mount" aria-hidden="true"></div>
            <div className="edit-badge">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4z"/></svg>
            </div>
          </div>
          <h2>Andrés Gómez</h2>
          <span className="role">Conductor</span>
        </div>

        <div className="info-list">
          <div className="info-item" data-profile-edit="open">
            <div className="ii">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
            </div>
            <div>
              <div className="ii-label">Nombre completo</div>
              <div className="ii-value" id="infoName">Andrés Gómez</div>
            </div>
            <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
          </div>
          <div className="info-item readonly">
            <div className="ii">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>
            </div>
            <div>
              <div className="ii-label">Correo electrónico</div>
              <div className="ii-value" id="infoEmail">andres.gomez@ejemplo.com</div>
            </div>
            <span className="readonly-badge">Solo lectura</span>
          </div>
          <div className="info-item" data-profile-edit="open">
            <div className="ii">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
            </div>
            <div>
              <div className="ii-label">Teléfono</div>
              <div className="ii-value" id="infoPhone">+57 300 123 4567</div>
            </div>
            <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
          </div>
          <div className="info-item" data-profile-edit="open">
            <div className="ii">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 21h18M6 21V7l6-4 6 4v14M9 21v-4h6v4"/></svg>
            </div>
            <div>
              <div className="ii-label">Empresa</div>
              <div className="ii-value" id="infoCompany">—</div>
            </div>
            <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
          </div>
          <div className="info-item" data-profile-edit="open">
            <div className="ii">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
            </div>
            <div>
              <div className="ii-label">Dirección</div>
              <div className="ii-value" id="infoAddress">—</div>
            </div>
            <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
          </div>
          <div className="info-item" data-profile-edit="open">
            <div className="ii">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
            </div>
            <div>
              <div className="ii-label">Ciudad</div>
              <div className="ii-value" id="infoCity">—</div>
            </div>
            <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
          </div>
        </div>
      </section>
      
      <section className="view" id="view-historial">
        <div className="tabs">
          <button className="tab active" data-filter="delivered">Entregados</button>
          <button className="tab" data-filter="closed">Cerrados</button>
        </div>

        <div className="filter-bar">
          <div className="filter-title">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
            Filtrar por ID, fecha y hora
          </div>
          <div className="filter-row" style={{ marginBottom: '8px' }}>
            <div className="filter-field" style={{ gridColumn: '1 / -1' }}>
              <label htmlFor="shipmentIdFilter">ID del envío</label>
              <input type="search" id="shipmentIdFilter" placeholder="Ej. 6dbd206a o código del envío" autoComplete="off" />
            </div>
          </div>
          <div className="filter-row">
            <div className="filter-field">
              <label htmlFor="dateFrom">Fecha desde</label>
              <input type="date" id="dateFrom" />
            </div>
            <div className="filter-field">
              <label htmlFor="dateTo">Fecha hasta</label>
              <input type="date" id="dateTo" />
            </div>
          </div>

          <div className="filter-row" style={{ marginTop: '8px' }}>
            <div className="filter-field">
              <label>Hora desde</label>
              <div className="time-group">
                <select id="hourFrom"></select>
                <select id="minFrom"></select>
                <select id="ampmFrom">
                  <option value="AM">a.m.</option>
                  <option value="PM">p.m.</option>
                </select>
              </div>
            </div>
            <div className="filter-field">
              <label>Hora hasta</label>
              <div className="time-group">
                <select id="hourTo"></select>
                <select id="minTo"></select>
                <select id="ampmTo">
                  <option value="AM">a.m.</option>
                  <option value="PM">p.m.</option>
                </select>
              </div>
            </div>
          </div>

          <div className="filter-actions">
            <button className="filter-btn" id="clearFilter">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/></svg>
              Limpiar
            </button>
            <button className="filter-btn apply" id="applyFilter">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
              Aplicar
            </button>
          </div>
        </div>

        <div className="filter-summary" id="filterSummary">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/></svg>
          <span id="filterSummaryText">Filtro activo</span>
          <button className="clear" id="clearSummary">Quitar</button>
        </div>

        <div className="shipment-list" id="shipmentList"></div>
      </section>

      
      <section className="view" id="view-config">
        <div className="config-section">
          <div className="config-section-title">Notificaciones</div>
          <div className="config-list">
            <div className="menu-item">
              <div className="mi">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9z"/><path d="M10 21a2 2 0 0 0 4 0"/></svg>
              </div>
              <div className="label">Notificaciones</div>
              <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
            </div>
          </div>
        </div>

        <div className="config-section">
          <div className="config-section-title">Preferencias de la app</div>
          <div className="config-list">
            <div className="menu-item" data-theme-action="open">
              <div className="mi blue">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>
              </div>
              <div>
                <div className="label">Tema</div>
                <div style={{ fontSize: '12px', color: 'var(--text-dim)' }} id="themeSummary">Oscuro (modo predeterminado)</div>
              </div>
              <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
            </div>
            <div className="menu-item">
              <div className="mi blue">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>
              </div>
              <div>
                <div className="label">Idioma</div>
                <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>Español</div>
              </div>
              <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
            </div>
            <div className="menu-item" data-account-rates-action="open">
              <div className="mi orange">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 2v20"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
              </div>
              <div>
                <div className="label">Tarifas</div>
                <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>Consulta las tarifas asignadas a tu cuenta</div>
              </div>
              <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
            </div>
          </div>
        </div>

        <div className="config-section">
          <div className="config-section-title">Privacidad</div>
          <div className="config-list">
            <div className="menu-item">
              <div className="mi green">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
              </div>
              <div>
                <div className="label">Datos y permisos</div>
                <div style={{ fontSize: '12px', color: 'var(--text-dim)' }}>Controla tu información</div>
              </div>
              <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
            </div>
          </div>
        </div>
      </section>

      
      <section className="view" id="view-ayuda">
        <div className="info-list">
          <div className="help-item" data-fas-action="open" role="button" tabIndex={0}>
            <div className="hi">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 1 1 5.8 1c0 2-3 2-3 4M12 17h.01"/></svg>
            </div>
            <div>
              <div className="hi-label">Preguntas frecuentes</div>
              <div className="hi-desc">Resuelve tus dudas más comunes</div>
            </div>
            <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
          </div>
          <div className="help-item" data-process-action="open" role="button" tabIndex={0}>
            <div className="hi">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg>
            </div>
            <div>
              <div className="hi-label">Cómo funciona</div>
              <div className="hi-desc">Conoce el proceso de entrega</div>
            </div>
            <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
          </div>
          <div className="help-item" data-support-action="open" role="button" tabIndex={0}>
            <div className="hi">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 18v-6a9 9 0 0 1 18 0v6"/><path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z"/></svg>
            </div>
            <div>
              <div className="hi-label">Soporte técnico</div>
              <div className="hi-desc">Contáctanos</div>
            </div>
            <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
          </div>
          <div className="help-item" data-terms-action="open" role="button" tabIndex={0}>
            <div className="hi">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
            </div>
            <div>
              <div className="hi-label">Términos y condiciones</div>
              <div className="hi-desc">Consulta la información legal</div>
            </div>
            <div className="chev"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6"/></svg></div>
          </div>
        </div>
      </section>
    </div>
  </div>
    </div>
  );
}
