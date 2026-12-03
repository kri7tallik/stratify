// Общие настройки: подключается в контент-скриптах и в попапе.
(() => {
  const DEFAULTS = Object.freeze({
    apiKey: '',
    myNickname: '',

    // Дизайн
    themeEnabled: true,
    themePreset: 'ember',
    accent: '', // пусто = цвет пресета
    ambient: 55, // яркость фонового свечения, 0..100
    siteRecolor: true, // перекрашивать оранжевый FACEIT в акцент темы
    surface: 'tinted', // tinted | oled | stock
    levelBadges: true, // свои значки уровней на сайте

    // Обои
    bgEnabled: false,
    bgSource: '', // data: URL картинки / GIF / видео
    bgKind: 'image', // image | video
    bgName: '',
    bgDim: 55, // затемнение, %
    bgBlur: 0, // размытие, px
    bgUiAlpha: 30, // прозрачность интерфейса FACEIT, %
    bgPos: 'center', // center | top | bottom
    customCss: '',

    // Модули
    featMatchroom: true,
    featVeto: true,
    featProfile: true,
    featQol: true,
    autoOpenRoom: true,
    statsDepth: 20, // сколько последних матчей брать для формы

    // QoL
    notifyMatch: true,
    matchSound: true,
    autoAccept: false,

    // Состояние UI
    drawerOpen: false,
  });

  // Акценты подобраны так, чтобы белый текст на кнопках FACEIT оставался читаемым
  const PRESETS = Object.freeze({
    ember: { name: 'Ember', a: '#ff5500', b: '#ffb020' },
    neon: { name: 'Neon', a: '#a020ff', b: '#00e5ff' },
    ice: { name: 'Ice', a: '#0a9be0', b: '#7ee8fa' },
    toxic: { name: 'Toxic', a: '#2fb344', b: '#c6ff3d' },
    blood: { name: 'Blood', a: '#e8133c', b: '#ff8a00' },
    steel: { name: 'Steel', a: '#5b6b86', b: '#c9d6ea' },
  });

  // Пороги уровней FACEIT CS2: [уровень, минимальный ELO]
  const LEVELS = Object.freeze([
    [1, 100], [2, 501], [3, 751], [4, 901], [5, 1051],
    [6, 1201], [7, 1351], [8, 1531], [9, 1751], [10, 2001],
  ]);

  // Запасной маппул, если матч не вернул список карт
  const DEFAULT_POOL = Object.freeze([
    'de_ancient', 'de_anubis', 'de_dust2', 'de_inferno', 'de_mirage', 'de_nuke', 'de_train',
  ]);

  globalThis.PulseConfig = { DEFAULTS, PRESETS, LEVELS, DEFAULT_POOL };
})();
