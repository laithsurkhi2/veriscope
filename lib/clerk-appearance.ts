const clerkAppearance = {
  variables: {
    colorBackground:    '#0d0d1a',
    colorInputBackground: 'rgba(255,255,255,0.04)',
    colorInputText:     '#f1f5f9',
    colorText:          '#f1f5f9',
    colorTextSecondary: '#94a3b8',
    colorPrimary:       '#6366f1',
    colorDanger:        '#f87171',
    colorSuccess:       '#4ade80',
    borderRadius:       '0.75rem',
    fontFamily:         'Inter, system-ui, sans-serif',
    fontSize:           '15px',
  },
  elements: {
    card: {
      background:   '#0d0d1a',
      border:       '1px solid rgba(255,255,255,0.075)',
      boxShadow:    '0 32px 64px rgba(0,0,0,0.6)',
      backdropFilter: 'blur(24px)',
    },
    headerTitle: {
      color: '#f1f5f9',
      fontWeight: '600',
      letterSpacing: '-0.02em',
    },
    headerSubtitle: {
      color: '#94a3b8',
    },
    socialButtonsBlockButton: {
      background:  'rgba(255,255,255,0.03)',
      border:      '1px solid rgba(255,255,255,0.09)',
      color:       '#e2e8f0',
      transition:  'background 0.15s',
    },
    socialButtonsBlockButtonText: {
      color: '#e2e8f0',
    },
    dividerLine: {
      background: 'rgba(255,255,255,0.07)',
    },
    dividerText: {
      color: '#475569',
    },
    formFieldLabel: {
      color:      '#cbd5e1',
      fontSize:   '0.8125rem',
      fontWeight: '500',
    },
    formFieldInput: {
      background:   'rgba(255,255,255,0.04)',
      border:       '1px solid rgba(255,255,255,0.1)',
      color:        '#f1f5f9',
      outline:      'none',
    },
    formButtonPrimary: {
      background:  '#6366f1',
      fontWeight:  '500',
      boxShadow:   '0 4px 20px rgba(99,102,241,0.35)',
      transition:  'background 0.15s, box-shadow 0.15s',
    },
    footerActionText: {
      color: '#64748b',
    },
    footerActionLink: {
      color: '#818cf8',
    },
    identityPreviewText: {
      color: '#cbd5e1',
    },
    identityPreviewEditButton: {
      color: '#818cf8',
    },
    badge: {
      display: 'none',
    },
    // Password requirement indicators
    formFieldInputShowPasswordButton: {
      color: '#64748b',
    },
  },
} as const;

export default clerkAppearance;
