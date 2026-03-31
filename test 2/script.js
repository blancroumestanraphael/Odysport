import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getAuth, signInWithPopup, GoogleAuthProvider, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

// ══════════════════════════════════════════════
//  BADGES DEFINITION
// ══════════════════════════════════════════════
const BADGES_DEF = {
    distance: [
        { id: 'dist_1',   emoji: '👣', name: 'Premier Pas',    desc: 'Parcourir 0.5 km',    check: s => s.totalDist >= 0.5 },
        { id: 'dist_2',   emoji: '🏃', name: 'Coureur',        desc: 'Parcourir 2 km',       check: s => s.totalDist >= 2 },
        { id: 'dist_5',   emoji: '🚀', name: 'Marathonien',    desc: 'Parcourir 5 km',       check: s => s.totalDist >= 5 },
        { id: 'dist_10',  emoji: '🌍', name: 'Globe-Trotteur', desc: 'Parcourir 10 km',      check: s => s.totalDist >= 10 },
    ],
    speed: [
        { id: 'spd_jog',  emoji: '🐢', name: 'Marcheur',       desc: 'Compléter une aventure en marchant', check: s => s.runs >= 1 },
        { id: 'spd_run',  emoji: '🐇', name: 'Sprinteur',      desc: 'Atteindre 12 km/h',   check: s => s.maxPace >= 12 },
        { id: 'spd_fast', emoji: '⚡', name: 'Éclair',         desc: 'Atteindre 18 km/h',   check: s => s.maxPace >= 18 },
        { id: 'spd_xp',   emoji: '💎', name: 'XP Master',      desc: 'Accumuler 1000 XP',   check: s => s.totalXP >= 1000 },
    ],
    adventure: [
        { id: 'adv_1',    emoji: '🗺️', name: 'Explorateur',    desc: 'Terminer 1 aventure', check: s => s.runs >= 1 },
        { id: 'adv_3',    emoji: '🧭', name: 'Aventurier',     desc: 'Terminer 3 aventures', check: s => s.runs >= 3 },
        { id: 'adv_5',    emoji: '🏆', name: 'Légende',        desc: 'Terminer 5 aventures', check: s => s.runs >= 5 },
        { id: 'adv_all',  emoji: '🌈', name: 'Touche-à-tout',  desc: 'Jouer les 3 scénarios', check: s => s.scenariosPlayed && s.scenariosPlayed.length >= 3 },
    ],
    special: [
        { id: 'sp_zombie',  emoji: '🧟', name: 'Survivant',     desc: 'Terminer Zombie',     check: s => s.scenariosPlayed && s.scenariosPlayed.includes('zombie') },
        { id: 'sp_spy',     emoji: '🕵️', name: 'Agent Secret',  desc: 'Terminer Espion',     check: s => s.scenariosPlayed && s.scenariosPlayed.includes('spy') },
        { id: 'sp_fantasy', emoji: '⚔️', name: 'Héros',         desc: 'Terminer Fantaisie',  check: s => s.scenariosPlayed && s.scenariosPlayed.includes('fantasy') },
        { id: 'sp_heritage',emoji: '🏛️', name: 'Historien',     desc: 'Terminer Héritage',   check: s => s.scenariosPlayed && s.scenariosPlayed.includes('heritage') },
        { id: 'sp_jury',    emoji: '🎓', name: 'Entrepreneur',   desc: 'Terminer Jury ESSEC', check: s => s.scenariosPlayed && s.scenariosPlayed.includes('jury') },
    ]
};

// ══════════════════════════════════════════════
//  FIREBASE
// ══════════════════════════════════════════════
const firebaseConfig = {
    apiKey: "AIzaSyCHLKN1BVphTOzFjEc0awR8lNipGD3r8B4",
    authDomain: "odysport-de6c6.firebaseapp.com",
    projectId: "odysport-de6c6",
    storageBucket: "odysport-de6c6.firebasestorage.app",
    messagingSenderId: "548736767356",
    appId: "1:548736767356:web:bfed9ff5c214f3debd00f9",
    measurementId: "G-HCB413BMQT"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const provider = new GoogleAuthProvider();

// ── Auth ──
async function loginWithGoogle() {
    try {
        await signInWithPopup(auth, provider);
    } catch (error) {
        console.error("Erreur login:", error);
    }
}
window.loginWithGoogle = loginWithGoogle;

// FIX : un seul onAuthStateChanged qui gère tout
onAuthStateChanged(auth, async (user) => {
    const overlay = document.getElementById('auth-overlay');
    if (user) {
        if (overlay) overlay.style.display = 'none';
        await loadProgress(user.uid);
    } else {
        if (overlay) overlay.style.display = 'flex';
    }
});

document.addEventListener('DOMContentLoaded', () => {
    const googleBtn = document.getElementById('btn-google-login');
    if (googleBtn) googleBtn.addEventListener('click', loginWithGoogle);
    initMap();
    initEventListeners();
    loadGameData();
    updateUI();
    updateCheckpointList();
});

// ── Firestore save/load ──
// FIX : saveProgress appelée uniquement sur les événements importants
// (checkpoint, fin d'aventure), PAS à chaque tick GPS
async function saveProgress() {
    const user = auth.currentUser;
    if (!user) return;
    try {
        await setDoc(doc(db, "users", user.uid), {
            totalXP: appState.totalXP,
            badges: appState.badges || [],
            nom: user.displayName,
            derniereMiseAJour: new Date()
        }, { merge: true });
        console.log("☁️ Données synchronisées sur Firestore");
    } catch (e) {
        console.error("Erreur de sauvegarde Cloud:", e);
    }
}

async function loadProgress(uid) {
    try {
        const docSnap = await getDoc(doc(db, "users", uid));
        if (docSnap.exists()) {
            const data = docSnap.data();
            appState.totalXP = data.totalXP || 0;
            appState.badges = data.badges || [];
            updateUI();
            console.log("✅ XP récupérée du Cloud :", appState.totalXP);
        } else {
            console.log("Nouvel utilisateur, pas encore de données.");
        }
    } catch (e) {
        console.error("Erreur de chargement Cloud:", e);
    }
}

// ══════════════════════════════════════════════
//  GLOBAL STATS (localStorage)
// ══════════════════════════════════════════════
function loadGlobalStats() {
    try { return JSON.parse(localStorage.getItem('odyssee_global') || '{}'); }
    catch(e) { return {}; }
}

function saveGlobalStats(s) {
    try { localStorage.setItem('odyssee_global', JSON.stringify(s)); } catch(e) {}
}

function getStats() {
    const g = loadGlobalStats();
    return {
        totalDist: g.totalDist || 0,
        totalXP: g.totalXP || 0,
        runs: g.runs || 0,
        maxPace: g.maxPace || 0,
        scenariosPlayed: g.scenariosPlayed || [],
        history: g.history || []
    };
}

function updateGlobalStats(sessionData) {
    const s = getStats();
    s.totalDist += sessionData.distance || 0;
    s.totalXP += sessionData.xp || 0;
    s.runs += 1;
    s.maxPace = Math.max(s.maxPace, sessionData.maxPace || 0);
    if (sessionData.scenario && !s.scenariosPlayed.includes(sessionData.scenario)) {
        s.scenariosPlayed.push(sessionData.scenario);
    }
    s.history.unshift({
        scenario: sessionData.scenario,
        mode: sessionData.mode,
        distance: sessionData.distance,
        xp: sessionData.xp,
        checkpoints: sessionData.checkpoints,
        date: new Date().toLocaleDateString('fr-FR')
    });
    if (s.history.length > 10) s.history = s.history.slice(0, 10);
    saveGlobalStats(s);
    return s;
}

// ══════════════════════════════════════════════
//  SIDEBAR LOGIC
// ══════════════════════════════════════════════
let sidebarOpen = false;

function toggleSidebar() {
    sidebarOpen = !sidebarOpen;
    document.getElementById('rightSidebar').classList.toggle('open', sidebarOpen);
    document.getElementById('sidebarToggle').classList.toggle('active', sidebarOpen);
    if (sidebarOpen) refreshSidebar();
}

function showTab(name) {
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
    document.querySelectorAll('.stab').forEach(b => b.classList.remove('active'));
    document.getElementById('tab-' + name).classList.add('active');
    event.target.classList.add('active');
    if (name === 'badges') renderBadges();
    if (name === 'stats') renderStats();
    if (name === 'share') refreshShareCard();
}

function refreshSidebar() {
    renderStats();
    refreshShareCard();
    renderBadges();
}

// ── STATS ──
function renderStats() {
    const s = getStats();

    document.getElementById('s-dist').textContent = (appState.distance || 0).toFixed(2);
    document.getElementById('s-xp').textContent = appState.totalXP || 0;
    document.getElementById('s-cp').textContent = `${appState.currentCheckpointIndex || 0}/5`;
    document.getElementById('s-pace').textContent = appState.pace || 0;

    const maxDist = Math.max(s.totalDist, 10);
    document.getElementById('bar-total-dist').style.width = Math.min(100, (s.totalDist / maxDist) * 100) + '%';
    document.getElementById('lbl-total-dist').textContent = s.totalDist.toFixed(1) + ' km';

    const maxXP = Math.max(s.totalXP, 1000);
    document.getElementById('bar-total-xp').style.width = Math.min(100, (s.totalXP / maxXP) * 100) + '%';
    document.getElementById('lbl-total-xp').textContent = s.totalXP;

    document.getElementById('bar-total-runs').style.width = Math.min(100, (s.runs / 10) * 100) + '%';
    document.getElementById('lbl-total-runs').textContent = s.runs;

    const histEl = document.getElementById('history-list');
    if (!s.history.length) {
        histEl.innerHTML = '<div style="text-align:center;color:var(--text2);font-size:12px;padding:16px 0">Aucune aventure terminée</div>';
    } else {
        const icons = { zombie: '🧟', spy: '🕵️', fantasy: '⚔️', heritage: '🏛️' };
        histEl.innerHTML = s.history.slice(0, 5).map(h => `
            <div class="history-item">
                <div class="history-icon">${icons[h.scenario] || '🏃'}</div>
                <div class="history-info">
                    <div class="history-name">${scenarioLabel(h.scenario, h.mode)}</div>
                    <div class="history-meta">${h.date} · ${h.checkpoints || 0}/5 checkpoints · ${(h.distance||0).toFixed(2)} km</div>
                </div>
                <div class="history-xp">+${h.xp || 0} XP</div>
            </div>
        `).join('');
    }
}

function scenarioLabel(sc, mode) {
    if (mode === 'jury') return '🎓 Jury ESSEC';
    if (mode === 'heritage') return '🏛 Héritage';
    const m = { zombie: '🧟 Zombie', spy: '🕵️ Espion', fantasy: '⚔️ Fantaisie' };
    return m[sc] || sc;
}

// ── SHARE ──
function refreshShareCard() {
    const dist = (appState.distance || 0).toFixed(2);
    const xp = appState.totalXP || 0;
    const cp = appState.currentCheckpointIndex || 0;
    const sc = appState.mode === 'jury' ? 'Jury ESSEC'
             : appState.mode === 'heritage' ? 'Héritage'
             : (appState.scenario === 'zombie' ? 'Zombie' : appState.scenario === 'spy' ? 'Espion' : 'Fantaisie');

    document.getElementById('pc-dist').textContent = dist;
    document.getElementById('pc-xp').textContent = xp;
    document.getElementById('pc-cp').textContent = `${cp}/5`;
    document.getElementById('pc-scenario').textContent = `Mode : ${sc}`;

    const earned = getEarnedBadges();
    document.getElementById('pc-badges').innerHTML = earned.slice(0, 6).map(b =>
        `<span class="perf-badge-mini">${b.emoji}</span>`
    ).join('');

    const txt = buildShareText(dist, xp, cp, sc, earned);
    document.getElementById('share-text-area').value = txt;
}

function buildShareText(dist, xp, cp, sc, badges) {
    const badgeStr = badges.length ? badges.map(b => b.emoji).join('') : '';
    return `🏃 L'Odyssée Sportive — ${sc}
📍 ${dist} km parcourus
⚡ ${xp} XP gagnés  
🎯 ${cp}/5 checkpoints
${badgeStr ? '🏅 Badges : ' + badgeStr : ''}
Rejoins l'aventure !`;
}

function copyPerfText() {
    const txt = document.getElementById('share-text-area').value;
    navigator.clipboard.writeText(txt).then(() => {
        const el = document.getElementById('share-copied');
        el.classList.add('show');
        setTimeout(() => el.classList.remove('show'), 2500);
    });
}

function shareWhatsApp() {
    const txt = encodeURIComponent(document.getElementById('share-text-area').value);
    window.open('https://wa.me/?text=' + txt, '_blank');
}

function shareNative() {
    const txt = document.getElementById('share-text-area').value;
    if (navigator.share) {
        navigator.share({ title: "L'Odyssée Sportive", text: txt });
    } else {
        copyPerfText();
    }
}

// ── BADGES ──
function getEarnedBadges() {
    const s = getStats();
    const merged = {
        ...s,
        totalDist: s.totalDist + (appState.distance || 0),
        totalXP: s.totalXP + (appState.totalXP || 0),
        maxPace: Math.max(s.maxPace, appState.pace || 0)
    };
    const all = [...BADGES_DEF.distance, ...BADGES_DEF.speed, ...BADGES_DEF.adventure, ...BADGES_DEF.special];
    return all.filter(b => b.check(merged));
}

function renderBadges() {
    const s = getStats();
    const merged = {
        ...s,
        totalDist: s.totalDist + (appState.distance || 0),
        totalXP: s.totalXP + (appState.totalXP || 0),
        maxPace: Math.max(s.maxPace, appState.pace || 0)
    };

    Object.entries(BADGES_DEF).forEach(([cat, badges]) => {
        const el = document.getElementById('badges-' + cat);
        if (!el) return;
        el.innerHTML = badges.map(b => {
            const unlocked = b.check(merged);
            return `
                <div class="badge-card ${unlocked ? 'unlocked' : 'locked'}">
                    <span class="badge-emoji">${b.emoji}</span>
                    <div class="badge-name">${b.name}</div>
                    <div class="badge-desc">${b.desc}</div>
                    ${unlocked ? '' : `<div class="badge-lock">🔒 Verrouillé</div>`}
                </div>
            `;
        }).join('');
    });
}

// ══════════════════════════════════════════════
//  APP STATE
// ══════════════════════════════════════════════
let appState = {
    isRunning: false,
    mode: 'fiction',
    scenario: 'zombie',
    distance: 0,
    totalXP: 0,
    pace: 0,
    maxPace: 0,
    inventory: [],
    badges: [],
    currentCheckpointIndex: 0,
    checkpoints: [],
    currentCheckpointMarker: null,
    guideLine: null,
    watchId: null,
    map: null,
    userMarker: null,
    userPath: null,
    pathPoints: [],
    lastPosition: null,
    lastTimestamp: null,
    adventureCompleted: false,
    userLat: null,
    userLng: null,
    _isRouting: false  // FIX : verrou anti-spam OSRM
};

// ══════════════════════════════════════════════
//  SCENARIOS DATA
// ══════════════════════════════════════════════
const scenariosData = {
    zombie: {
        name: "Poursuite Zombie",
        intro: "🧟 ATTENTION ! Une horde de zombies est à tes trousses ! Atteins le premier point de sécurité. Plus tu cours vite, plus tu as de chances de leur échapper !",
        victory: "🎉 FÉLICITATIONS ! Tu as réussi à semer les zombies et à atteindre la zone sécurisée ! +500 XP !",
        checkpoints: [
            { name: "Le Refuge", desc: "Abri temporaire" },
            { name: "La Rivière", desc: "Traverse pour les semer" },
            { name: "La Forêt", desc: "Cache-toi dans les bois" },
            { name: "Le Village", desc: "Cherche de l'aide" },
            { name: "La Base", desc: "Zone sécurisée" }
        ]
    },
    spy: {
        name: "Mission Espionnage",
        intro: "🕵️‍♂️ Mission top secrète. Récupère le colis au premier point de rendez-vous. Sois discret, on te surveille !",
        victory: "🎉 MISSION RÉUSSIE ! Tu as livré le colis secret à destination ! +500 XP !",
        checkpoints: [
            { name: "Boîte aux Lettres", desc: "Point de drop" },
            { name: "Le Café", desc: "Rendez-vous" },
            { name: "La Gare", desc: "Échange de documents" },
            { name: "L'Ambassade", desc: "Livraison partielle" },
            { name: "Le QG", desc: "Mission accomplie" }
        ]
    },
    fantasy: {
        name: "Quête Fantastique",
        intro: "⚔️ Héros, une quête légendaire t'attend ! Récupère le premier artefact. La magie ancienne te guide !",
        victory: "🎉 BRAVE HÉROS ! Tu as récolté tous les artefacts ! Le royaume est sauvé ! +500 XP !",
        checkpoints: [
            { name: "Arbre Sacré", desc: "Artefact Nature" },
            { name: "Fontaine Magique", desc: "Artefact des Eaux" },
            { name: "Pierre Runique", desc: "Artefact des Anciens" },
            { name: "Temple Oublié", desc: "Artefact Sacré" },
            { name: "Cœur du Royaume", desc: "Artefact Ultime" }
        ]
    }
};

const heritageData = {
    intro: "🏛 Mode Héritage activé ! Suis ce parcours historique. Chaque étape révèle une anecdote fascinante.",
    victory: "🎉 BRAVO ! Tu as complété le parcours historique ! +500 XP !",
    checkpoints: [
        { name: "Point de Vue", desc: "Panorama historique" },
        { name: "Lieu de Mémoire", desc: "Événement marquant" },
        { name: "Monument Local", desc: "Architecture remarquable" },
        { name: "Place Centrale", desc: "Cœur de la cité" },
        { name: "Jardin Public", desc: "Espace vert historique" }
    ]
};

const juryData = {
    intro: `🎓 LE VOYAGE ENTREPRENEURIAL — Bienvenue !

Vous êtes un entrepreneur en devenir, et aujourd'hui est le jour où vous présentez votre projet devant un jury d'investisseurs.

Avant cela, vous devez parcourir les étapes clés de votre Business Model Canvas à travers le campus ESSEC. Chaque lieu que vous visitez représente une brique de votre modèle, et chaque histoire vous rapproche de la validation finale de votre projet.

📍 Rendez-vous à votre premier checkpoint : Le Grand Hall.`,

    victory: `🎉 FÉLICITATIONS, ENTREPRENEUR !

Vous avez validé toutes les briques de votre Business Model Canvas. Le jury vous applaudit.

Votre pitch final :
"L'Odyssée Sportive n'est pas qu'une application. C'est une nouvelle façon de vivre le sport, où chaque utilisateur devient le héros de sa propre aventure. Une expérience unique, immersive, et sociale, qui transforme l'effort en plaisir et la performance en récit."

Le jury hoche la tête, convaincu. Vous avez réussi. +500 XP !`,

    checkpoints: [
        {
            name: "Le Grand Hall",
            desc: "Segment Clientèle",
            lat: 49.033818,
            lng: 2.077515,
            story: `🏁 CHECKPOINT 1 — SEGMENT CLIENTÈLE
Grand Hall

Vous arrivez à l'entrée du campus ESSEC, là où tout commence. Autour de vous, des étudiants vaquent à leurs occupations. Parmi eux, deux figures se détachent :

👤 Jean, 25 ans, étudiant en MBA, toujours en train de courir entre les cours. Il cherche une manière de rendre ses footings moins monotones et plus stimulants.

👤 Marie, 30 ans, professeure de yoga et adepte de marches méditatives. Elle rêve d'une façon d'engager ses élèves dans des parcours plus ludiques.

Ces deux personnages représentent vos personas principaux : des individus actifs, en quête d'aventure et de motivation. Ils sont le cœur de votre cible, ceux pour qui vous avez conçu L'Odyssée Sportive.

💬 Une voix résonne dans votre tête : "Comprendre ses clients, c'est la première étape pour construire quelque chose qui a du sens."

➡️ Votre prochaine étape : la cafétéria.`
        },
        {
            name: "Cafétéria",
            desc: "Canaux de Distribution",
            lat: 49.033486,
            lng: 2.077073,
            story: `☕ CHECKPOINT 2 — CANAUX DE DISTRIBUTION
Cafétéria de l'ESSEC

La cafétéria de l'ESSEC est un lieu de rencontres et d'échanges. Autour des tables, des étudiants discutent des dernières tendances.

Vous vous asseyez avec une tasse de café, réfléchissant aux meilleurs moyens de toucher vos clients. Trois options s'offrent à vous :

📱 Les réseaux sociaux (TikTok, Instagram) : idéaux pour toucher les jeunes et créer du buzz.

🏋️ Les partenariats avec des salles de sport : pour atteindre directement les sportifs réguliers.

💬 Le bouche-à-oreille : grâce à l'effet viral des aventures partagées entre amis.

Vous réalisez que la combinaison des réseaux sociaux et des partenariats sera la plus efficace. Les réseaux pour la visibilité, les partenariats pour la crédibilité et l'accès à une audience ciblée.

➡️ Il ne vous reste plus qu'à finaliser votre modèle économique. Direction : le K-lab !`
        },
        {
            name: "Le K-lab",
            desc: "Ressources Clés + Partenaires",
            lat: 49.033261,
            lng: 2.076792,
            story: `📚 CHECKPOINT 3 — RESSOURCES CLÉS & PARTENAIRES
K-lab

La bibliothèque de l'ESSEC est un lieu chargé de savoir. Entre les rayonnages, vous trouvez les ressources qui vont vous permettre de bâtir votre projet :

📖 Des livres sur l'entrepreneuriat et l'innovation, symbolisant votre savoir-faire et votre expertise.

💻 Un ordinateur portable ouvert sur du code, représentant la technologie qui sous-tend votre application.

📌 Un post-it collé sur une étagère, portant le logo de Décathlon — un partenaire potentiel pour des parcours sponsorisés et des collaborations stratégiques.

Ces éléments, combinés à vos compétences, forment les ressources clés de votre projet. Sans eux, rien ne serait possible. Mais ils ne suffisent pas à eux seuls.

Il vous faut maintenant définir ce qui rendra votre offre unique.

➡️ Votre prochaine destination : le Grand Amphithéâtre.`
        },
        {
            name: "Le Grand Amphithéâtre",
            desc: "Proposition de Valeur",
            lat: 49.034202,
            lng: 2.077431,
            story: `🎤 CHECKPOINT 4 — PROPOSITION DE VALEUR
Grand Amphithéâtre

L'amphithéâtre 101 est un lieu où les idées prennent vie. Assis sur les gradins, vous réfléchissez à ce qui distingue L'Odyssée Sportive des autres applications de sport.

Une voix intérieure vous murmure :
"Qu'est-ce qui fait que les utilisateurs choisiraient ton application plutôt qu'une autre ?"

Vous réalisez que votre force réside dans l'expérience unique que vous offrez :

🚀 Pas juste un suivi de performance, mais une aventure narrative où chaque pas fait avancer une histoire.

📊 Pas seulement des données, mais une immersion qui motive et captive.

🤝 Pas un simple outil, mais une expérience sociale à partager.

Votre proposition de valeur est claire : transformer chaque footing en une aventure épique, où le sport devient un jeu et chaque utilisateur le héros de sa propre histoire.

➡️ Il est temps de penser à la distribution. Votre prochaine étape : la salle du jury`
        },
        {
            name: "Salle du Jury",
            desc: "Modèle Économique",
            lat: 49.034246,
            lng: 2.076953,
            story: `🎓 CHECKPOINT 5 — MODÈLE ÉCONOMIQUE
Salle du Jury

Vous voici dans la salle du jury, le lieu où tout se décide. Devant vous, les membres du jury vous observent, attendant que vous leur présentiez votre modèle économique.

Vous prenez une profonde inspiration et commencez :

💰 "Notre modèle repose sur trois piliers :

1️⃣ Un abonnement premium à 3€/mois, offrant des scénarios exclusifs et des fonctionnalités avancées.

2️⃣ Des partenariats avec des marques comme Décathlon, pour des parcours sponsorisés et des collaborations gagnant-gagnant.

3️⃣ Une version B2B, permettant aux villes, aux entreprises ou aux événements de créer leurs propres parcours thématiques."

"Avec ces revenus, nous couvrons nos coûts de développement, de marketing et d'acquisition de partenariats, tout en assurant une croissance durable."

🏁 Tous les checkpoints validés ! Attendez le verdict du jury...`
        }
    ]
};

// ══════════════════════════════════════════════
//  INIT
// ══════════════════════════════════════════════
function initMap() {
    // FIX : centre cohérent avec les checkpoints jury (campus ESSEC Cergy)
    appState.map = L.map('map').setView([49.0336, 2.0771], 17);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap', maxZoom: 19
    }).addTo(appState.map);

    // FIX : userPath en orange vif — trace de course
    appState.userPath = L.polyline([], { color: '#f97316', weight: 4, opacity: 0.7 }).addTo(appState.map);

    // Pre-display jury checkpoints on map
    juryData.checkpoints.forEach((cp, i) => {
        const icon = L.divIcon({ className: 'checkpoint-marker', html: '🎓', iconSize: [28, 28] });
        L.marker([cp.lat, cp.lng], { icon })
            .bindPopup(`<b>${i+1}. ${cp.name}</b><br><small>${cp.desc}</small>`)
            .addTo(appState.map);
    });
}

function initEventListeners() {
    document.getElementById('startBtn').addEventListener('click', requestLocationAndStart);
    document.getElementById('resetBtn').addEventListener('click', resetOdyssey);
    document.getElementById('playAudioBtn').addEventListener('click', playNarration);

    document.querySelectorAll('.mode-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            appState.mode = btn.dataset.mode;
            document.getElementById('scenarioContainer').style.display =
                appState.mode === 'fiction' ? 'block' : 'none';
            updateCheckpointList();
        });
    });

    document.querySelectorAll('.scenario-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.scenario-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            appState.scenario = btn.dataset.scenario;
            updateCheckpointList();
        });
    });
}

// ══════════════════════════════════════════════
//  GPS & GAME
// ══════════════════════════════════════════════
function requestLocationAndStart() {
    if (!navigator.geolocation) { setNarration("❌ Géolocalisation non supportée."); return; }
    setNarration("📍 Recherche de ta position... Accepte la géolocalisation !");
    navigator.geolocation.getCurrentPosition(
        pos => {
            appState.userLat = pos.coords.latitude;
            appState.userLng = pos.coords.longitude;
            startOdyssey();
        },
        err => {
            if (err.code === 1) setNarration("🔒 GPS refusé. Active la géolocalisation !");
            else setNarration("⚠️ Impossible d'accéder à ta position.");
        },
        { enableHighAccuracy: true, timeout: 10000 }
    );
}

async function startOdyssey() {
    // Wake Lock pour garder l'écran allumé
    if (navigator.wakeLock) {
        navigator.wakeLock.request('screen').catch(() => {
            console.log("Wake Lock non supporté ou refusé.");
        });
    }

    if (appState.isRunning) return;
    appState.isRunning = true;
    appState.distance = 0;
    appState.totalXP = 0;
    appState.pace = 0;
    appState.maxPace = 0;
    appState.inventory = [];
    appState.currentCheckpointIndex = 0;
    appState.pathPoints = [];
    appState.adventureCompleted = false;
    appState.checkpoints = [];
    appState._isRouting = false;
    appState._isReaching = false;

    if (appState.userPath) appState.userPath.setLatLngs([]);
    if (appState.guideLine) { appState.map.removeLayer(appState.guideLine); appState.guideLine = null; }

    updateUI();
    updateCheckpointList();
    createNextCheckpoint(appState.userLat, appState.userLng);
    startGPS();

    // Mode jury : intro fixe + audio
    if (appState.mode === 'jury') {
        setNarration(juryData.intro);
        autoPlayAudio('intro');
        saveGameData();
        return;
    }

    // Modes fiction et heritage : intro générée par IA
    setNarration("🎬 Génération de l'intro en cours...");
    const introIA = await generateIntro();

    if (introIA) {
        setNarration(introIA);
    } else {
        const introFallback = appState.mode === 'fiction'
            ? (scenariosData[appState.scenario]?.intro || scenariosData.zombie.intro)
            : heritageData.intro;
        setNarration(introFallback);
    }

    saveGameData();
}

async function generateIntro() {
    try {
        const heure = new Date().getHours();
        const momentJournee = heure < 6 ? "nuit" : heure < 12 ? "matin" : heure < 18 ? "après-midi" : "soir";
        const res = await fetch("/.netlify/functions/narrate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                type: "intro",
                scenario: appState.mode === 'fiction' ? appState.scenario : appState.mode,
                totalCheckpoints: getTotalCheckpoints(),
                momentJournee,
                userLat: appState.userLat,
                userLng: appState.userLng
            })
        });
        const data = await res.json();
        return data.text || null;
    } catch(e) { return null; }
}

function startGPS() {
    appState.watchId = navigator.geolocation.watchPosition(
        onPositionUpdate, onGPSError,
        { enableHighAccuracy: true, timeout: 15000, maximumAge: 5000 }
    );
}

async function onPositionUpdate(position) {
    const { latitude, longitude, speed } = position.coords;
    const timestamp = position.timestamp;

    // Calcul de la vitesse
    if (speed !== null && speed !== undefined && speed >= 0) {
        appState.pace = Math.round(speed * 3.6);
    } else if (appState.lastPosition && appState.lastTimestamp) {
        const timeDiff = (timestamp - appState.lastTimestamp) / 1000;
        if (timeDiff > 0) {
            const d = calculateDistance(appState.lastPosition.lat, appState.lastPosition.lng, latitude, longitude);
            const spd = d / timeDiff;
            if (spd > 0.3) appState.pace = Math.round(spd * 3.6);
        }
    }
    appState.maxPace = Math.max(appState.maxPace, appState.pace);

    // Calcul de la distance (FIX : saveProgress retiré ici — trop fréquent)
    if (appState.lastPosition) {
        const dm = calculateDistance(appState.lastPosition.lat, appState.lastPosition.lng, latitude, longitude);
        if (dm > 0 && dm < 100) {
            appState.distance += dm / 1000;
            appState.totalXP += Math.floor(dm / 5);
        }
    }

    updateUI();

    // Trace de course
    appState.pathPoints.push([latitude, longitude]);
    if (appState.userPath) appState.userPath.setLatLngs(appState.pathPoints);

    // Gestion checkpoint
    if (!appState.adventureCompleted && appState.checkpoints[appState.currentCheckpointIndex]) {
        const cp = appState.checkpoints[appState.currentCheckpointIndex];
        if (!cp.reached) {
            const dtcp = calculateDistance(latitude, longitude, cp.lat, cp.lng);
            updateCheckpointDistance(dtcp);
            // FIX : updateGuideLine ne sera appelée que si _isRouting est false (verrou interne)
            await updateGuideLine(latitude, longitude, cp.lat, cp.lng);
            if (dtcp < 35) reachCurrentCheckpoint();
        }
    }

    // Marqueur utilisateur
    if (appState.userMarker) {
        appState.userMarker.setLatLng([latitude, longitude]);
    } else {
        const icon = L.divIcon({ className: 'runner-marker', html: '🏃‍♂️', iconSize: [32, 32] });
        appState.userMarker = L.marker([latitude, longitude], { icon }).addTo(appState.map);
    }
    appState.map.setView([latitude, longitude], 16);
    appState.lastPosition = { lat: latitude, lng: longitude };
    appState.lastTimestamp = timestamp;

    if (sidebarOpen) refreshSidebar();
    saveGameData();
}

// FIX : fonction updateGuideLine entièrement réécrite
// - verrou _isRouting pour éviter le spam OSRM à chaque tick GPS
// - couleurs distinctes : bleu (#60a5fa) pour la route OSRM, jaune (#facc15) pour le fallback ligne droite
// - orange (#f97316) réservé exclusivement à userPath (trace de course)
async function updateGuideLine(uLat, uLng, cLat, cLng) {
    if (appState._isRouting) return; // verrou : on ne relance pas si une requête est en cours
    appState._isRouting = true;

    if (appState.guideLine) {
        appState.map.removeLayer(appState.guideLine);
        appState.guideLine = null;
    }

    try {
        const url = `https://router.project-osrm.org/route/v1/foot/${uLng},${uLat};${cLng},${cLat}?overview=full&geometries=geojson`;
        const res = await fetch(url);
        const data = await res.json();

        if (data.code === "Ok" && data.routes?.[0]) {
            const coords = data.routes[0].geometry.coordinates.map(([lng, lat]) => [lat, lng]);
            const distM = data.routes[0].distance;
            // Route OSRM réelle → bleu
            appState.guideLine = L.polyline(coords, {
                color: '#60a5fa', weight: 3, dashArray: '8,8', opacity: 0.85
            }).addTo(appState.map);
            updateCheckpointDistance(distM);
        } else {
            // Fallback OSRM sans route → jaune ligne droite
            appState.guideLine = L.polyline([[uLat, uLng], [cLat, cLng]], {
                color: '#facc15', weight: 2, dashArray: '5,10', opacity: 0.7
            }).addTo(appState.map);
        }
    } catch(e) {
        // Erreur réseau → jaune ligne droite
        appState.guideLine = L.polyline([[uLat, uLng], [cLat, cLng]], {
            color: '#facc15', weight: 2, dashArray: '5,10', opacity: 0.7
        }).addTo(appState.map);
    } finally {
        appState._isRouting = false; // libère le verrou dans tous les cas
    }
}

function updateCheckpointDistance(dist) {
    const el = document.querySelector(`.checkpoint-item[data-step="${appState.currentCheckpointIndex + 1}"]`);
    if (el) {
        const s = el.querySelector('.checkpoint-distance');
        if (s) s.textContent = `À ${Math.round(dist)}m`;
    }
}

async function fetchNearbyPOI(lat, lng, radius = 300) {
    const query = `
        [out:json][timeout:10];
        (
          node["amenity"~"fountain|bench|statue|place_of_worship|library|theatre|cinema|restaurant|cafe"](around:${radius},${lat},${lng});
          node["leisure"~"park|playground|pitch|garden|sports_centre"](around:${radius},${lat},${lng});
          node["historic"~"monument|memorial|castle|ruins"](around:${radius},${lat},${lng});
          node["tourism"~"attraction|viewpoint|artwork|museum"](around:${radius},${lat},${lng});
          node["public_transport"~"stop_position|platform"](around:${radius},${lat},${lng});
        );
        out body 10;
    `;
    try {
        const res = await fetch("https://overpass-api.de/api/interpreter", {
            method: "POST",
            body: query
        });
        const data = await res.json();
        const named = data.elements.filter(e => e.tags?.name);
        if (!named.length) return null;
        const pick = named[Math.floor(Math.random() * Math.min(named.length, 5))];
        return {
            lat: pick.lat,
            lng: pick.lon,
            name: pick.tags.name,
            type: pick.tags.amenity || pick.tags.leisure || pick.tags.historic || pick.tags.tourism || pick.tags.public_transport || "lieu"
        };
    } catch(e) { return null; }
}

async function generateNarration(poi, scenario, checkpointIndex, totalCheckpoints) {
    try {
        const res = await fetch("/.netlify/functions/narrate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                type: "checkpoint",
                poi,
                scenario,
                checkpointIndex,
                totalCheckpoints,
                pace: appState.pace,
                distance: Math.round(appState.distance * 100) / 100,
                inventory: appState.inventory
            })
        });
        const data = await res.json();
        return data.text || null;
    } catch(e) { return null; }
}

async function createNextCheckpoint(cLat, cLng) {
    const list = getCurrentCheckpointList();
    if (appState.currentCheckpointIndex >= list.length) { completeAdventure(); return; }

    const cpData = list[appState.currentCheckpointIndex];
    let cpLat, cpLng, cpDist;

    if (appState.mode === 'jury' && cpData.lat && cpData.lng) {
        cpLat = cpData.lat;
        cpLng = cpData.lng;
        cpDist = Math.round(calculateDistance(cLat, cLng, cpLat, cpLng));
    } else {
        const poi = await fetchNearbyPOI(cLat, cLng);
        if (poi) {
            cpLat = poi.lat;
            cpLng = poi.lng;
            cpDist = Math.round(calculateDistance(cLat, cLng, cpLat, cpLng));
            cpData._poiName = poi.name;
            cpData._poiType = poi.type;
        } else {
            const dist = 100 + Math.random() * 150;
            const angle = Math.random() * 2 * Math.PI;
            const latOff = (dist / 111320) * Math.cos(angle);
            const lngOff = (dist / (111320 * Math.cos(cLat * Math.PI / 180))) * Math.sin(angle);
            cpLat = cLat + latOff;
            cpLng = cLng + lngOff;
            cpDist = Math.round(dist);
        }
    }

    const cp = {
        index: appState.currentCheckpointIndex,
        name: cpData.name,
        description: cpData.desc,
        lat: cpLat, lng: cpLng,
        distance: cpDist,
        reached: false
    };

    if (appState.checkpoints.length <= appState.currentCheckpointIndex) appState.checkpoints.push(cp);
    else appState.checkpoints[appState.currentCheckpointIndex] = cp;

    if (appState.currentCheckpointMarker) appState.map.removeLayer(appState.currentCheckpointMarker);
    const icon = L.divIcon({ className: 'checkpoint-marker', html: appState.mode === 'jury' ? '🎓' : '🎯', iconSize: [32, 32] });
    appState.currentCheckpointMarker = L.marker([cp.lat, cp.lng], { icon })
        .bindPopup(`${appState.mode === 'jury' ? '🎓' : '🎯'} ${cp.name}<br>📍 À ${cp.distance}m`).addTo(appState.map);

    updateCheckpointList();
    const narration = appState.mode === 'jury'
        ? `🎓 ÉTAPE ${appState.currentCheckpointIndex + 1}/${list.length} : ${cp.name}\n📍 ${cpData.desc}\n\nDirige-toi vers ce point (${cp.distance}m). L'histoire t'attend là-bas !`
        : `🎯 ÉTAPE ${appState.currentCheckpointIndex + 1}/${list.length} : ${cp.name}\n\nDirige-toi vers ce point (${cp.distance}m).`;
    setNarration(narration);
}

async function reachCurrentCheckpoint() {
    const cp = appState.checkpoints[appState.currentCheckpointIndex];
    if (cp.reached) return;
    cp.reached = true;
    appState.inventory.push(`🏅 ${cp.name}`);
    appState.totalXP += 100;

    if (appState.currentCheckpointMarker) {
        const doneIcon = L.divIcon({ className: 'completed-marker', html: '✅', iconSize: [28, 28] });
        appState.currentCheckpointMarker.setIcon(doneIcon);
    }
    if (appState.guideLine) { appState.map.removeLayer(appState.guideLine); appState.guideLine = null; }
    appState._isRouting = false; // FIX : libère le verrou quand on valide un checkpoint

    updateUI();
    updateCheckpointList();
    await saveProgress(); // FIX : saveProgress uniquement ici (événement important)

    if (appState.mode === 'jury') {
        const juryCP = juryData.checkpoints[cp.index];
        setNarration(juryCP?.story || `🎓 ${cp.name} validé ! Continuez votre voyage entrepreneurial.`);
        autoPlayAudio(`cp${cp.index}`);
    } else {
        const cpData = getCurrentCheckpointList()[cp.index];
        const poiName = cpData._poiName || cp.name;
        const poiType = cpData._poiType || "lieu";
        setNarration("✍️ Génération de l'histoire en cours...");
        const narration = await generateNarration(
            { name: poiName, type: poiType },
            appState.scenario,
            cp.index,
            getTotalCheckpoints()
        );
        setNarration(narration || getFallbackStory(cp.name, appState.mode, appState.scenario, getPaceLevel(appState.pace)));
        if (narration) autoPlayAudio(null);
    }

    appState.currentCheckpointIndex++;

    if (appState.currentCheckpointIndex >= getTotalCheckpoints()) {
        completeAdventure();
    } else {
        createNextCheckpoint(appState.lastPosition.lat, appState.lastPosition.lng);
    }
    saveGameData();
}

function completeAdventure() {
    appState.adventureCompleted = true;
    appState.totalXP += 500;
    updateUI();
    updateCheckpointList();
    saveProgress(); // FIX : saveProgress uniquement ici

    setTimeout(() => { showShareCard(); }, 1500);

    if (sidebarOpen) refreshSidebar();

    const victory = appState.mode === 'jury'
        ? juryData.victory
        : appState.mode === 'fiction'
            ? scenariosData[appState.scenario]?.victory
            : heritageData.victory;
    setNarration(victory);
    if (appState.mode === 'jury') autoPlayAudio('victory');

    if (appState.currentCheckpointMarker) appState.map.removeLayer(appState.currentCheckpointMarker);
    if (appState.guideLine) { appState.map.removeLayer(appState.guideLine); appState.guideLine = null; }

    updateGlobalStats({
        distance: appState.distance,
        xp: appState.totalXP,
        maxPace: appState.maxPace,
        checkpoints: appState.currentCheckpointIndex,
        scenario: appState.mode === 'jury' ? 'jury' : appState.mode === 'heritage' ? 'heritage' : appState.scenario,
        mode: appState.mode
    });

    if (sidebarOpen) refreshSidebar();
    saveGameData();
}

function resetOdyssey() {
    if (appState.watchId) { navigator.geolocation.clearWatch(appState.watchId); appState.watchId = null; }
    stopCurrentAudio();

    appState.isRunning = false;
    appState.distance = 0;
    appState.totalXP = 0;
    appState.pace = 0;
    appState.maxPace = 0;
    appState.inventory = [];
    appState.currentCheckpointIndex = 0;
    appState.pathPoints = [];
    appState.lastPosition = null;
    appState.checkpoints = [];
    appState.adventureCompleted = false;
    appState._isRouting = false; // FIX : reset du verrou

    if (appState.userPath) appState.userPath.setLatLngs([]);
    if (appState.currentCheckpointMarker) { appState.map.removeLayer(appState.currentCheckpointMarker); appState.currentCheckpointMarker = null; }
    if (appState.guideLine) { appState.map.removeLayer(appState.guideLine); appState.guideLine = null; }
    if (appState.userMarker) { appState.map.removeLayer(appState.userMarker); appState.userMarker = null; }

    updateUI();
    updateCheckpointList();
    setNarration("👋 Odyssée réinitialisée. Choisis ton aventure et clique sur Démarrer !");
    if (sidebarOpen) refreshSidebar();
    saveGameData();
}

// ══════════════════════════════════════════════
//  UI HELPERS
// ══════════════════════════════════════════════
function updateUI() {
    document.getElementById('distance').innerText = Math.round(appState.distance * 100) / 100;
    document.getElementById('xp').innerText = appState.totalXP;
    document.getElementById('pace').innerText = appState.pace;
    document.getElementById('inventoryCount').innerText = appState.inventory.length;
}

function setNarration(text) {
    const el = document.getElementById('narrationText');
    if (el) el.innerText = text;
}

function updateCheckpointList() {
    const container = document.getElementById('checkpointList');
    const stepIndicator = document.getElementById('stepIndicator');
    const list = getCurrentCheckpointList();
    stepIndicator.textContent = `${appState.currentCheckpointIndex}/${list.length}`;

    if (!appState.isRunning) {
        container.innerHTML = '<div class="checkpoint-placeholder">Démarre ton aventure pour voir les étapes</div>';
        return;
    }

    container.innerHTML = list.map((cp, idx) => {
        const done = idx < appState.currentCheckpointIndex;
        const cur = idx === appState.currentCheckpointIndex && !appState.adventureCompleted;
        const cpData = appState.checkpoints[idx];
        const dist = cpData?.distance ? `À ${cpData.distance}m` : '';
        return `
            <div class="checkpoint-item ${done ? 'completed' : ''} ${cur ? 'current' : ''}" data-step="${idx + 1}">
                <div class="checkpoint-icon">${done ? '✅' : cur ? '🎯' : '⭕'}</div>
                <div class="checkpoint-info">
                    <div class="checkpoint-name">${cp.name}</div>
                    <div class="checkpoint-status">${done ? 'Complété' : cur ? 'En cours' : 'À venir'}</div>
                </div>
                ${cur ? `<div class="checkpoint-distance">${dist}</div>` : ''}
            </div>
        `;
    }).join('');
}

// ══════════════════════════════════════════════
//  AUDIO SYSTEM — MP3 + SpeechSynthesis fallback
// ══════════════════════════════════════════════
const JURY_AUDIO = {
    intro:   null,
    cp0:     null,
    cp1:     null,
    cp2:     null,
    cp3:     null,
    cp4:     null,
    victory: null,
};

let currentAudio = null;
let audioBtn = null;

function getAudioBtn() {
    if (!audioBtn) audioBtn = document.getElementById('playAudioBtn');
    return audioBtn;
}

function setAudioBtnState(state) {
    const btn = getAudioBtn();
    btn.classList.remove('playing', 'loading');
    const label = btn.querySelector('.audio-wave-label');
    if (state === 'playing') {
        btn.classList.add('playing');
        if (label) label.textContent = '■ Stop';
    } else if (state === 'loading') {
        btn.classList.add('loading');
        if (label) label.textContent = '⏳ Chargement…';
    } else {
        if (label) label.textContent = '🔊 Lire';
    }
}

function stopCurrentAudio() {
    if (currentAudio) {
        currentAudio.pause();
        currentAudio.currentTime = 0;
        currentAudio = null;
    }
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setAudioBtnState('idle');
}

function playAudioKey(key) {
    stopCurrentAudio();
    const url = JURY_AUDIO[key];
    if (url) {
        setAudioBtnState('loading');
        const audio = new Audio(url);
        currentAudio = audio;
        audio.oncanplaythrough = () => {
            setAudioBtnState('playing');
            audio.play().catch(() => fallbackSpeech());
        };
        audio.onended = () => { currentAudio = null; setAudioBtnState('idle'); };
        audio.onerror = () => { currentAudio = null; fallbackSpeech(); };
        audio.load();
    } else {
        fallbackSpeech();
    }
}

function fallbackSpeech() {
    if (!('speechSynthesis' in window)) { setAudioBtnState('idle'); return; }
    window.speechSynthesis.cancel();
    const text = document.getElementById('narrationText').innerText;
    if (!text) { setAudioBtnState('idle'); return; }

    const clean = text.replace(/[\u{1F000}-\u{1FFFF}]/gu, '')
                      .replace(/[🎓📚🎤☕🏁📍➡️💬💻📌🚀📊🤝💰1️⃣2️⃣3️⃣🏋️🏁■✅🎯⭕]/g, '')
                      .replace(/\n{3,}/g, '\n\n')
                      .trim();

    const u = new SpeechSynthesisUtterance(clean);
    u.lang = 'fr-FR';
    u.rate = 0.88;
    u.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const frVoice = voices.find(v => v.lang.startsWith('fr') && v.localService)
                 || voices.find(v => v.lang.startsWith('fr'));
    if (frVoice) u.voice = frVoice;

    u.onstart = () => setAudioBtnState('playing');
    u.onend = () => setAudioBtnState('idle');
    u.onerror = () => setAudioBtnState('idle');

    setAudioBtnState('playing');
    window.speechSynthesis.speak(u);
}

function playNarration() {
    const btn = getAudioBtn();
    if (btn.classList.contains('playing')) {
        stopCurrentAudio();
        return;
    }
    const text = document.getElementById('narrationText').innerText;
    if (!text || text.includes("Bienvenue") || text.includes("Démarre")) return;
    fallbackSpeech();
}

function autoPlayAudio(key) {
    setTimeout(() => playAudioKey(key), 600);
}

// ══════════════════════════════════════════════
//  HELPERS
// ══════════════════════════════════════════════
function getFallbackStory(name, mode, scenario, paceLevel) {
    const fast = paceLevel.includes("rapide");
    if (mode === 'fiction') {
        const s = {
            zombie: `🧟 ${name} ! ${fast ? "Ton sprint a semé les zombies !" : "Les grognements se rapprochent..."} Continue vers le prochain point !`,
            spy: `🕵️ ${name} validé. ${fast ? "Personne ne t'a repéré." : "Reste discret."} Continue ta mission.`,
            fantasy: `⚔️ ${name}... ${fast ? "La magie coule dans tes veines !" : "Ressens la puissance du lieu."} La quête continue.`
        };
        return s[scenario] || s.zombie;
    }
    return `🏛 ${name} — Un lieu chargé d'histoire. Continue ton exploration !`;
}

function calculateDistance(lat1, lng1, lat2, lng2) {
    const R = 6371e3, φ1 = lat1 * Math.PI/180, φ2 = lat2 * Math.PI/180;
    const Δφ = (lat2-lat1)*Math.PI/180, Δλ = (lng2-lng1)*Math.PI/180;
    const a = Math.sin(Δφ/2)**2 + Math.cos(φ1)*Math.cos(φ2)*Math.sin(Δλ/2)**2;
    return 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a)) * R;
}

function getPaceLevel(pace) {
    if (pace < 4) return "lent (marche)";
    if (pace < 9) return "moyen (jogging)";
    return "rapide (sprint)";
}

function getCurrentCheckpointList() {
    if (appState.mode === 'jury') return juryData.checkpoints;
    return appState.mode === 'fiction'
        ? (scenariosData[appState.scenario]?.checkpoints || scenariosData.zombie.checkpoints)
        : heritageData.checkpoints;
}

function getTotalCheckpoints() { return getCurrentCheckpointList().length; }

function onGPSError(error) {
    const msgs = { 1: "🔒 GPS refusé.", 2: "📡 Position indisponible.", 3: "⏱ Timeout GPS." };
    setNarration(msgs[error.code] || "⚠️ Erreur GPS.");
}

function saveGameData() {
    try {
        localStorage.setItem('odyssee_save', JSON.stringify({
            totalXP: appState.totalXP,
            inventory: appState.inventory,
            currentCheckpointIndex: appState.currentCheckpointIndex,
            adventureCompleted: appState.adventureCompleted,
            mode: appState.mode,
            scenario: appState.scenario
        }));
    } catch(e) {}
}

function loadGameData() {
    try {
        const d = JSON.parse(localStorage.getItem('odyssee_save') || '{}');
        if (d.totalXP) appState.totalXP = d.totalXP;
        if (d.inventory) appState.inventory = d.inventory;
        if (d.mode) {
            appState.mode = d.mode;
            document.querySelectorAll('.mode-btn').forEach(b => b.classList.toggle('active', b.dataset.mode === d.mode));
            document.getElementById('scenarioContainer').style.display = d.mode === 'fiction' ? 'block' : 'none';
        }
        if (d.scenario) {
            appState.scenario = d.scenario;
            document.querySelectorAll('.scenario-btn').forEach(b => b.classList.toggle('active', b.dataset.scenario === d.scenario));
        }
    } catch(e) {}
}

// ── SHARE CARD ──
function showShareCard() {
    document.getElementById('card-dist').innerText = appState.distance.toFixed(1);
    document.getElementById('card-xp').innerText = appState.totalXP;
    document.getElementById('card-pace').innerText = appState.maxPace;
    document.getElementById('card-cp').innerText = `${appState.currentCheckpointIndex}/${getTotalCheckpoints()}`;
    document.getElementById('card-date').innerText = new Date().toLocaleDateString('fr-FR');

    const scenarioName = appState.mode === 'jury' ? "VOYAGE ENTREPRENEUR"
                       : appState.mode === 'heritage' ? "HÉRITAGE"
                       : (appState.scenario === 'zombie' ? "SURVIE ZOMBIE"
                       : appState.scenario === 'spy' ? "MISSION ESPION" : "QUÊTE FANTASTIQUE");
    document.getElementById('card-scenario-name').innerText = scenarioName;

    const badgesRow = document.getElementById('card-badges-list');
    const earned = getEarnedBadges();
    badgesRow.innerHTML = earned.map(b => `<span class="badge-mini" title="${b.name}">${b.emoji}</span>`).join('');

    document.getElementById('share-card-overlay').style.display = 'flex';
}

window.closeShareCard = function() {
    document.getElementById('share-card-overlay').style.display = 'none';
};

window.downloadCard = function() {
    const area = document.getElementById('capture-area');
    if (typeof html2canvas !== 'undefined') {
        html2canvas(area, { backgroundColor: '#1a1a1a', scale: 2 }).then(canvas => {
            const link = document.createElement('a');
            link.download = `odyssee-score-${Date.now()}.png`;
            link.href = canvas.toDataURL();
            link.click();
        });
    } else {
        alert("Erreur: Bibliothèque de capture non chargée.");
    }
};

// ══════════════════════════════════════════════
//  MENU LATÉRAL GAUCHE
// ══════════════════════════════════════════════
function toggleLeftMenu() {
    const menu = document.getElementById('left-menu');
    const burger = document.getElementById('menu-burger');
    // Le CSS utilise .side-menu.active (pas .open)
    const isOpen = menu.classList.toggle('active');
    burger.classList.toggle('active', isOpen);
}

function showSection(name) {
    document.querySelectorAll('.content-section').forEach(s => s.style.display = 'none');
    const app = document.getElementById('appContainer');
    if (name === 'game') {
        if (app) app.style.display = 'block';
    } else {
        if (app) app.style.display = 'none';
        const section = document.getElementById('section-' + name);
        if (section) section.style.display = 'block';
    }
    // Ferme le menu gauche après navigation
    const menu = document.getElementById('left-menu');
    const burger = document.getElementById('menu-burger');
    if (menu) menu.classList.remove('active');
    if (burger) burger.classList.remove('active');
}

function goToHome() {
    document.querySelectorAll('.content-section').forEach(s => s.style.display = 'none');
    const app = document.getElementById('appContainer');
    if (app) app.style.display = 'block';
    const menu = document.getElementById('left-menu');
    const burger = document.getElementById('menu-burger');
    if (menu) menu.classList.remove('active');
    if (burger) burger.classList.remove('active');
}

// ══════════════════════════════════════════════
//  EXPORTS GLOBAUX
// ══════════════════════════════════════════════
window.toggleSidebar = toggleSidebar;
window.toggleLeftMenu = toggleLeftMenu;
window.showSection = showSection;
window.goToHome = goToHome;
window.showTab = showTab;
window.startOdyssey = startOdyssey;
window.resetOdyssey = resetOdyssey;
window.requestLocationAndStart = requestLocationAndStart;
window.playNarration = playNarration;
window.copyPerfText = copyPerfText;
window.shareWhatsApp = shareWhatsApp;
window.shareNative = shareNative;
