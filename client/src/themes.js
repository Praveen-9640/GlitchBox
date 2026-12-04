export const THEME_STORAGE_KEY = 'faceplay_theme'

export const WEBSITE_THEMES = [
  {
    id: 'default',
    name: 'FacePlay Default',
    swatches: ['#110B10', '#3A0F34', '#EAAA00'],
  },
  {
    id: 'royal-aurora',
    name: 'Royal Aurora',
    swatches: ['#DDE4EC', '#240D2E', '#F5A623'],
  },
  {
    id: 'lavender-mocha',
    name: 'Lavender Mocha',
    swatches: ['#231917', '#E4E6EB', '#C9B6FF'],
  },
  {
    id: 'forest-ember',
    name: 'Forest Ember',
    swatches: ['#121414', '#164232', '#E11D48'],
  },
  {
    id: 'midnight-sakura',
    name: 'Midnight Sakura',
    swatches: ['#0B132B', '#FF7EB6', '#6FFFE9'],
  },
  {
    id: 'arctic-ember',
    name: 'Arctic Ember',
    swatches: ['#F3F7FB', '#123B3A', '#F97316'],
  },
]

export function getSavedTheme() {
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (saved && WEBSITE_THEMES.some((t) => t.id === saved)) return saved
  } catch {}
  return 'default'
}

export function applyWebsiteTheme(themeId) {
  const valid = WEBSITE_THEMES.some((t) => t.id === themeId) ? themeId : 'default'
  if (typeof document !== 'undefined') {
    if (valid === 'default') {
      document.documentElement.removeAttribute('data-theme')
    } else {
      document.documentElement.setAttribute('data-theme', valid)
    }
  }
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, valid)
  } catch {}
  return valid
}
