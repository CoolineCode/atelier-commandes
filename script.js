/* =====================================================================
   L'Atelier des Rêves — Appli de prise de commande (V1)
   Vanilla JS. Deux sources de données interchangeables :
   - DemoStore     : localStorage, données d'exemple
   - SupabaseStore : base Supabase (voir supabase/schema.sql)
   ===================================================================== */
(function () {
  'use strict';

  // =====================================================================
  //  VERSION DE L'APPLI
  //  À changer à chaque publication, en même temps que version.json et
  //  les « ?v=... » de index.html (VS Code : Ctrl+Shift+H, remplacer partout).
  // =====================================================================
  const APP_VERSION = '2026-11-30.3';

  const CFG = Object.assign({ MODE: 'demo', SUPABASE_URL: '', SUPABASE_ANON_KEY: '', NOM_BOUTIQUE: "L'Atelier des Rêves" }, window.APP_CONFIG || {});
  const logoImg = document.querySelector('.rail-logo img');
  const LOGO_SRC = logoImg ? logoImg.getAttribute('src') : 'assets/logo.png';

  /* ------------------------------------------------------------------
     Utilitaires
     ------------------------------------------------------------------ */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (v) => String(v == null ? '' : v)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  const num = (v, d = 0) => { const n = Number(String(v).replace(',', '.')); return Number.isFinite(n) ? n : d; };
  const uid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
    : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);

  const euroFmt = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
  const eur = (n) => euroFmt.format(Number(n) || 0);
  const pct = (t) => (Math.round(Number(t) * 1000) / 10).toString().replace('.', ',') + ' %';

  // Dates en heure locale, toujours au format AAAA-MM-JJ (jamais toISOString : décalage UTC)
  const pad = (n) => String(n).padStart(2, '0');
  const toDateStr = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseDate = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, m - 1, d); };
  const today = () => toDateStr(new Date());
  const addDays = (s, n) => { const d = parseDate(s); d.setDate(d.getDate() + n); return toDateStr(d); };
  const diffDays = (a, b) => Math.round((parseDate(a) - parseDate(b)) / 86400000);
  const weekday = (s) => parseDate(s).getDay(); // 0 = dimanche
  const mondayOf = (s) => { const w = weekday(s); return addDays(s, w === 0 ? -6 : 1 - w); };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const fmtDay = (s, opts) => cap(parseDate(s).toLocaleDateString('fr-FR', opts || { weekday: 'long', day: 'numeric', month: 'long' }));
  const fmtShort = (s) => parseDate(s).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const fmtDateTime = (iso) => iso ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';
  const relDay = (s) => {
    const d = diffDays(s, today());
    if (d === 0) return "Aujourd'hui";
    if (d === 1) return 'Demain';
    if (d === -1) return 'Hier';
    return null;
  };
  const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const timeToMin = (t) => { const [h, m] = String(t).split(':').map(Number); return h * 60 + (m || 0); };
  const minToTime = (m) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
  const fmtTime = (t) => t ? t.replace(':', 'h') : '';

  const safeStorage = {
    get(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    remove(k) { try { window.localStorage.removeItem(k); } catch (e) { /* ignore */ } }
  };

  /* ------------------------------------------------------------------
     Icônes (traits simples, couleur héritée)
     ------------------------------------------------------------------ */
  const ICONS = {
    day: '<path d="M12 3v2M12 19v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M3 12h2M19 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/><circle cx="12" cy="12" r="4"/>',
    list: '<path d="M8 6h13M8 12h13M8 18h13"/><circle cx="3.5" cy="6" r="1"/><circle cx="3.5" cy="12" r="1"/><circle cx="3.5" cy="18" r="1"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    calendar: '<rect x="3" y="4.5" width="18" height="16" rx="3"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>',
    cake: '<path d="M4 21h16M5 21v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7"/><path d="M5 16c1.5 1.2 3 1.2 4.5 0s3-1.2 4.5 0 3 1.2 4.5 0"/><path d="M12 12V8M12 5.5c.8-.9.8-1.8 0-2.5-.8.7-.8 1.6 0 2.5z"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    left: '<path d="M15 18l-6-6 6-6"/>',
    right: '<path d="M9 18l6-6-6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
    phone: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
    alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    print: '<path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    upload: '<path d="M12 21V9M7 14l5-5 5 5M4 3h16"/>'
  };
  const icon = (name) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  /* ------------------------------------------------------------------
     Référentiels
     ------------------------------------------------------------------ */
  const STATUTS = {
    recue: { label: 'Reçue', next: 'preparation', action: 'Commencer' },
    preparation: { label: 'En préparation', next: 'prete', action: 'Marquer prête' },
    prete: { label: 'Prête', next: 'retiree', action: 'Marquer retirée' },
    retiree: { label: 'Retirée' },
    annulee: { label: 'Annulée' }
  };
  const FLOW = ['recue', 'preparation', 'prete', 'retiree'];
  const CANAUX = { telephone: 'Téléphone', boutique: 'En boutique', email: 'Email', reseaux: 'Réseaux sociaux', autre: 'Autre' };
  const MOYENS = ['Carte bancaire', 'Espèces', 'Chèque', 'Virement', 'Autre'];
  const MOYENS_ACOMPTE = ['Carte bancaire', 'Espèces', 'Chèque', 'Virement', 'Lien SumUp'];
  const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || '').trim());
  const TVAS = [0.055, 0.10, 0.20];
  const CATEGORIES = ['Entremets', 'Tarte', 'Bûche', 'Galette', "Gâteau d'anniversaire", 'Pièce montée / wedding cake', 'Petits gâteaux', 'Viennoiserie', 'Chocolat / confiserie', 'Autre'];
  const SAISONS = ["Toute l'année", 'Galette', 'Saint-Valentin', 'Pâques', 'Fête des mères', 'Fête des pères', 'Été', 'Halloween', 'Noël', 'Autre'];

  const DEFAULT_SETTINGS = {
    creneau_minutes: 30,
    max_commandes_creneau: 4,
    capacite_jour: 25,
    horaires: {
      0: { ouvert: true, debut: '08:00', fin: '13:00', pause_debut: '', pause_fin: '' },
      1: { ouvert: false, debut: '08:00', fin: '19:00', pause_debut: '', pause_fin: '' },
      2: { ouvert: true, debut: '08:00', fin: '19:00', pause_debut: '', pause_fin: '' },
      3: { ouvert: true, debut: '08:00', fin: '19:00', pause_debut: '', pause_fin: '' },
      4: { ouvert: true, debut: '08:00', fin: '19:00', pause_debut: '', pause_fin: '' },
      5: { ouvert: true, debut: '08:00', fin: '19:00', pause_debut: '', pause_fin: '' },
      6: { ouvert: true, debut: '08:00', fin: '19:00', pause_debut: '', pause_fin: '' }
    },
    fermetures: [],
    // Boutique : les retraits se font uniquement à la boutique (adresse reprise dans les emails)
    boutique: { nom: "L'Atelier des Rêves", adresse: '47 rue Pierre Catteau, 59110 Leers', telephone: '', email: '' },
    lieux: [{ id: 'boutique', nom: 'À la boutique', adresse: '', infos: '' }],
    // Acompte et emails
    acompte_defaut: 10,
    paiement_texte: 'Carte bancaire ou espèces',
    email_conservation: '',
    email_annulation: '',
    email_pied: '',
    email_expediteur: '',
    email_copie_boutique: true,
    // Rappel avant le retrait (envoyé par Supabase, désactivé tant qu'il n'est pas validé)
    rappel_actif: false,
    rappel_heure: '11:30',
    rappel_jours: 2
  };
  const mergeSettings = (data) => {
    const d = data || {};
    const out = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    ['creneau_minutes', 'max_commandes_creneau', 'capacite_jour', 'acompte_defaut', 'rappel_jours'].forEach((k) => { if (d[k] != null && d[k] !== '') out[k] = Number(d[k]); });
    if (typeof d.rappel_heure === 'number') out.rappel_heure = `${pad(Math.floor(d.rappel_heure))}:${pad(Math.round((d.rappel_heure % 1) * 60))}`;
    else if (/^\d{2}:\d{2}$/.test(d.rappel_heure || '')) out.rappel_heure = d.rappel_heure;
    if (d.horaires) for (let i = 0; i < 7; i++) if (d.horaires[i]) out.horaires[i] = Object.assign(out.horaires[i], d.horaires[i]);
    if (Array.isArray(d.fermetures)) out.fermetures = d.fermetures;
    if (d.boutique) out.boutique = Object.assign(out.boutique, d.boutique);
    if (Array.isArray(d.lieux)) out.lieux = out.lieux.map((l) => Object.assign(l, d.lieux.find((x) => x.id === l.id) || {}));
    ['paiement_texte', 'email_conservation', 'email_annulation', 'email_pied', 'email_expediteur', 'site_url'].forEach((k) => { if (typeof d[k] === 'string') out[k] = d[k]; });
    ['email_copie_boutique', 'rappel_actif'].forEach((k) => { if (typeof d[k] === 'boolean') out[k] = d[k]; });
    // Tailles autorisées par type de gâteau : { "Bûche": [1, 4, 8], "Galette": [6] }
    if (d.tailles && typeof d.tailles === 'object') {
      out.tailles = {};
      Object.keys(d.tailles).forEach((k) => {
        if (!Array.isArray(d.tailles[k])) return;
        out.tailles[k] = [...new Set(d.tailles[k].map((n) => Math.round(Number(n))).filter((n) => n > 0 && n <= 500))].sort((a, b) => a - b);
      });
    }
    return out;
  };
  const lieuById = (id) => S.settings.lieux.find((l) => l.id === (id || 'boutique')) || S.settings.lieux[0];
  const lieuAdresse = (l) => (l.adresse || (l.id === 'boutique' ? S.settings.boutique.adresse : '') || '').trim();
  // Montants d'une commande : reste à payer = total TTC moins l'acompte (0 si déjà payée)
  const acompteOf = (o) => round2(Number(o.acompte_montant) || 0);
  const resteOf = (o) => o.paye ? 0 : Math.max(0, round2(Number(o.total_ttc || 0) - acompteOf(o)));

  /* ------------------------------------------------------------------
     Données de démonstration (relatives à la date du jour)
     ------------------------------------------------------------------ */
  function buildDemoData() {
    const t = today();
    const y = parseDate(t).getFullYear();
    const P = (nom, format, categorie, saison, prix_ttc, prix_ht_pro, delai, allergenes, description) => ({
      id: uid(), nom, format, categorie, saison, prix_ttc, prix_ht_pro, tva: 0.055, delai_jours: delai,
      allergenes, description, actif: true, nb_parts: partsFromFormat(format), recette: nom, created_at: new Date().toISOString()
    });
    const products = [
      P('Bûche praliné noisette', '6 parts', 'Bûche', 'Noël', 34, null, 3, 'Gluten, œufs, lait, fruits à coque', 'Biscuit noisette, mousse praliné, croustillant feuilletine'),
      P('Bûche framboise vanille', '6 parts', 'Bûche', 'Noël', 34, null, 3, 'Gluten, œufs, lait', 'Mousse vanille, insert framboise'),
      P('Bûche chocolat intense', '8 parts', 'Bûche', 'Noël', 42, null, 3, 'Gluten, œufs, lait, soja', 'Trois textures de chocolat noir'),
      P('Galette frangipane', '6 parts', 'Galette', 'Galette', 22, 17.5, 2, 'Gluten, œufs, lait, fruits à coque', 'Feuilletage pur beurre, crème d’amande'),
      P('Fraisier', '6 parts', 'Entremets', "Toute l'année", 30, null, 2, 'Gluten, œufs, lait', 'Génoise, crème mousseline, fraises fraîches'),
      Object.assign(P('Fraisier', '8 parts', 'Entremets', "Toute l'année", 39, null, 2, 'Gluten, œufs, lait', 'Génoise, crème mousseline, fraises fraîches'), { id: 'demo-fraisier-8' }),
      P('Paris-Brest', '6 parts', 'Entremets', "Toute l'année", 28, null, 2, 'Gluten, œufs, lait, fruits à coque', 'Pâte à choux, crème praliné'),
      P('Entremets trois chocolats', '8 parts', 'Entremets', "Toute l'année", 32, null, 2, 'Gluten, œufs, lait, soja', ''),
      P('Tarte citron meringuée', '8 parts', 'Tarte', "Toute l'année", 26, 21, 1, 'Gluten, œufs, lait', ''),
      P('Number cake', '10 parts', "Gâteau d'anniversaire", "Toute l'année", 45, null, 5, 'Gluten, œufs, lait', 'Chiffre ou lettre, décor au choix'),
      P('Assortiment de mignardises', '24 pièces', 'Petits gâteaux', "Toute l'année", 36, 28, 3, 'Gluten, œufs, lait, fruits à coque', ''),
      P('Plateau mignardises pro', '50 pièces', 'Petits gâteaux', "Toute l'année", 69, 55, 4, 'Gluten, œufs, lait, fruits à coque', 'Réservé aux professionnels')
    ];
    const byName = (n) => n === 'Fraisier 8' ? products.find((p) => p.id === 'demo-fraisier-8') : products.find((p) => p.nom === n);
    const C = (nom, telephone, email, type, societe) => ({ id: uid(), nom, telephone, email, type: type || 'particulier', societe: societe || '', siret: '', notes: '', created_at: new Date().toISOString() });
    const customers = [
      C('Camille Lefebvre', '06 12 45 78 31', 'camille.lefebvre@exemple.fr'),
      C('Julien Morel', '06 33 21 09 87', ''),
      C('Sophie Dubois', '07 61 22 48 15', 'sophie.d@exemple.fr'),
      C('Nadia Benali', '06 98 14 52 63', ''),
      C('Lucas Vermeulen', '06 45 87 12 09', 'lucas.v@exemple.fr'),
      C('Marie Delattre', '06 71 30 66 42', ''),
      C('Élodie Lambert', '07 82 54 19 70', 'elodie.lambert@exemple.fr'),
      C('Hugo Desmet', '06 27 93 41 58', ''),
      C('Cabinet Leroy & Associés', '03 20 00 00 00', 'accueil@leroy-associes.exemple', 'pro', 'Cabinet Leroy & Associés'),
      C('Café du Parvis', '03 20 11 11 11', 'contact@cafeduparvis.exemple', 'pro', 'Café du Parvis')
    ];
    const cu = (n) => customers.find((c) => c.nom === n);

    const orders = []; const items = []; let seq = 0;
    const O = (dayOffset, creneau, client, lines, statut, extra) => {
      const c = cu(client);
      const order = Object.assign({
        id: uid(), numero: `CMD-${y}-${String(++seq).padStart(5, '0')}`,
        customer_id: c.id, client_nom: c.nom, client_tel: c.telephone, client_email: c.email,
        type: c.type, canal: 'telephone', date_retrait: addDays(t, dayOffset), creneau, statut: statut || 'recue',
        message_gateau: '', allergies: '', notes: '', paye: false, moyen_paiement: null, paye_le: null,
        acompte_montant: 0, acompte_moyen: null, acompte_le: null, lieu_retrait: 'boutique', confirmation_envoyee_le: null, rappel_envoye_le: null,
        created_at: new Date(Date.now() - 86400000 * 3).toISOString(), updated_at: new Date().toISOString()
      }, extra || {});
      const its = lines.map(([nom, q], i) => {
        const p = byName(nom);
        return Object.assign({ id: uid(), order_id: order.id, product_id: p.id, libelle: p.nom, format: p.format, position: i },
          priceLine(lineFromProduct(p, order.type), q, order.type));
      });
      Object.assign(order, sumLines(its));
      if (order.statut === 'retiree' && !order.paye) Object.assign(order, { paye: true, moyen_paiement: 'Carte bancaire', paye_le: new Date().toISOString() });
      orders.push(order); items.push(...its);
    };
    O(-1, '10:00', 'Hugo Desmet', [['Fraisier', 1]], 'retiree');
    O(-1, '16:30', 'Marie Delattre', [['Tarte citron meringuée', 1]], 'retiree');
    O(0, '09:30', 'Camille Lefebvre', [['Paris-Brest', 1]], 'prete', { message_gateau: '' });
    O(0, '11:00', 'Cabinet Leroy & Associés', [['Plateau mignardises pro', 2]], 'prete', { canal: 'email', notes: 'Livraison à l’accueil du cabinet, demander Mme Roussel' });
    O(0, '11:00', 'Julien Morel', [['Number cake', 1]], 'preparation', { message_gateau: 'Joyeux anniversaire Léon — chiffre 7', allergies: 'Sans fruits à coque' });
    O(0, '15:00', 'Sophie Dubois', [['Fraisier', 1], ['Tarte citron meringuée', 1]], 'recue');
    O(0, '17:30', 'Nadia Benali', [['Entremets trois chocolats', 1]], 'recue', { canal: 'boutique', paye: true, moyen_paiement: 'Espèces', paye_le: new Date().toISOString() });
    O(1, '10:30', 'Lucas Vermeulen', [['Fraisier', 2]], 'recue', { message_gateau: 'Bon départ Claire !', acompte_montant: 20, acompte_moyen: 'Espèces', acompte_le: new Date().toISOString() });
    O(1, '12:00', 'Café du Parvis', [['Assortiment de mignardises', 3], ['Tarte citron meringuée', 2]], 'recue', { canal: 'email' });
    O(1, '16:00', 'Élodie Lambert', [['Paris-Brest', 1], ['Fraisier 8', 1]], 'recue');
    O(2, '09:00', 'Marie Delattre', [['Entremets trois chocolats', 1], ['Assortiment de mignardises', 1]], 'recue');
    O(3, '14:30', 'Camille Lefebvre', [['Number cake', 1]], 'recue', { message_gateau: 'Lettre A, décor fleurs roses' });
    O(4, '11:30', 'Hugo Desmet', [['Fraisier', 1]], 'annulee', { notes: 'Annulée par le client au téléphone' });
    O(5, '10:00', 'Sophie Dubois', [['Tarte citron meringuée', 2]], 'recue');
    const xmas = `${y}-12-24`;
    if (diffDays(xmas, t) > 0) {
      O(diffDays(xmas, t), '09:00', 'Élodie Lambert', [['Bûche praliné noisette', 1]], 'recue', { acompte_montant: 10, acompte_moyen: 'Lien SumUp', acompte_le: new Date().toISOString() });
      O(diffDays(xmas, t), '09:30', 'Julien Morel', [['Bûche chocolat intense', 1], ['Bûche framboise vanille', 1]], 'recue');
      O(diffDays(xmas, t), '10:00', 'Cabinet Leroy & Associés', [['Bûche praliné noisette', 6]], 'recue', { canal: 'email' });
    }

    const milestones = [
      { id: uid(), nom: 'Noël', debut_commandes: `${y}-11-15`, fin_commandes: `${y}-12-21`, debut_retrait: `${y}-12-22`, fin_retrait: `${y}-12-24`, capacite_jour: 60, notes: 'Bûches uniquement le 24' },
      { id: uid(), nom: 'Galette des rois', debut_commandes: `${y}-12-26`, fin_commandes: `${y + 1}-01-30`, debut_retrait: `${y + 1}-01-02`, fin_retrait: `${y + 1}-01-31`, capacite_jour: 40, notes: '' }
    ];
    const settings = mergeSettings({ fermetures: [{ id: uid(), debut: `${y}-12-25`, fin: `${y + 1}-01-01`, libelle: 'Congés de fin d’année' }] });
    // Parts réalisées : fraisier pour la semaine, bûche praliné pour Noël
    const productions = [
      { id: uid(), recette: 'Fraisier', date_debut: t, date_fin: addDays(t, 5), parts: 40, notes: '', created_at: new Date().toISOString() },
      { id: uid(), recette: 'Bûche praliné noisette', date_debut: `${y}-12-22`, date_fin: `${y}-12-24`, parts: 60, notes: '', created_at: new Date().toISOString() }
    ];
    return { products, customers, orders, items, milestones, productions, settings, seq };
  }

  /* ------------------------------------------------------------------
     Calcul des prix
     Particulier : le prix de référence est le TTC.
     Professionnel : le prix de référence est le HT.
     Arrondi ligne par ligne, puis somme des lignes.
     ------------------------------------------------------------------ */
  function lineFromProduct(p, type) {
    const tva = Number(p.tva) || 0;
    const unit_ttc = p.prix_ttc != null ? Number(p.prix_ttc) : round2(Number(p.prix_ht_pro || 0) * (1 + tva));
    const unit_ht = (type === 'pro' && p.prix_ht_pro != null && p.prix_ht_pro !== '') ? Number(p.prix_ht_pro) : round2(unit_ttc / (1 + tva));
    return { unit_ttc, unit_ht, tva };
  }
  function priceLine(base, quantite, type) {
    const q = Math.max(0, Math.round(Number(quantite) || 0));
    const tva = Number(base.tva) || 0;
    let unit_ht, unit_ttc, total_ht, total_ttc;
    if (type === 'pro') {
      unit_ht = round2(base.unit_ht);
      unit_ttc = round2(unit_ht * (1 + tva));
      total_ht = round2(unit_ht * q);
      total_ttc = round2(total_ht * (1 + tva));
    } else {
      unit_ttc = round2(base.unit_ttc);
      unit_ht = round2(unit_ttc / (1 + tva));
      total_ttc = round2(unit_ttc * q);
      total_ht = round2(total_ttc / (1 + tva));
    }
    return { quantite: q, tva, prix_unitaire_ht: unit_ht, prix_unitaire_ttc: unit_ttc, total_ht, total_ttc };
  }
  function sumLines(lines) {
    const total_ht = round2(lines.reduce((s, l) => s + Number(l.total_ht || 0), 0));
    const total_ttc = round2(lines.reduce((s, l) => s + Number(l.total_ttc || 0), 0));
    return { total_ht, total_ttc, total_tva: round2(total_ttc - total_ht) };
  }

  /* ------------------------------------------------------------------
     Sources de données
     ------------------------------------------------------------------ */
  // Bibliothèques tierces hébergées avec l'appli (versions figées, voir vendor/LICENSES.md)
  const LIBS = {
    supabase: 'vendor/supabase-js-2.119.2.js',
    exceljs: 'vendor/exceljs-4.4.0.min.js'
  };
  const loadedScripts = new Map();
  function loadScript(src) {
    if (loadedScripts.has(src)) return loadedScripts.get(src);
    const p = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src; s.async = true;
      s.onload = () => resolve();
      s.onerror = () => { loadedScripts.delete(src); reject(new Error('Impossible de charger ' + src)); };
      document.head.appendChild(s);
    });
    loadedScripts.set(src, p);
    return p;
  }

  const DEMO_KEY = 'atelier-reves-demo-v1';

  const DemoStore = {
    label: 'Démo',
    data: null,
    persist() { safeStorage.set(DEMO_KEY, JSON.stringify(this.data)); },
    async init() {
      const raw = safeStorage.get(DEMO_KEY);
      try { this.data = raw ? JSON.parse(raw) : null; } catch (e) { this.data = null; }
      if (!this.data || !Array.isArray(this.data.orders)) { this.data = buildDemoData(); this.persist(); }
      if (!Array.isArray(this.data.productions)) this.data.productions = [];
      this.data.settings = mergeSettings(this.data.settings);
      return { user: { email: 'mode démo' } };
    },
    async loadAll() { return JSON.parse(JSON.stringify(this.data)); },
    async saveOrder(order, items) {
      const d = this.data; const now = new Date().toISOString();
      let saved;
      if (order.id) {
        const i = d.orders.findIndex((o) => o.id === order.id);
        if (i < 0) throw new Error('Commande introuvable');
        saved = Object.assign({}, d.orders[i], order, { updated_at: now });
        d.orders[i] = saved;
        d.items = d.items.filter((it) => it.order_id !== order.id);
      } else {
        d.seq = (d.seq || 0) + 1;
        saved = Object.assign({ statut: 'recue', paye: false }, order, {
          id: uid(), numero: `CMD-${new Date().getFullYear()}-${String(d.seq).padStart(5, '0')}`, created_at: now, updated_at: now
        });
        d.orders.push(saved);
      }
      const savedItems = items.map((it, i) => Object.assign({}, it, { id: uid(), order_id: saved.id, position: i }));
      d.items.push(...savedItems);
      this.persist();
      return { order: JSON.parse(JSON.stringify(saved)), items: JSON.parse(JSON.stringify(savedItems)) };
    },
    async updateOrder(id, patch) {
      const o = this.data.orders.find((x) => x.id === id);
      if (!o) throw new Error('Commande introuvable');
      Object.assign(o, patch, { updated_at: new Date().toISOString() });
      this.persist();
      return JSON.parse(JSON.stringify(o));
    },
    async upsert(table, row) {
      const list = this.data[table];
      const r = Object.assign({}, row);
      if (!r.id) { r.id = uid(); r.created_at = new Date().toISOString(); list.push(r); }
      else { const i = list.findIndex((x) => x.id === r.id); if (i >= 0) list[i] = Object.assign(list[i], r); else list.push(r); }
      this.persist();
      return JSON.parse(JSON.stringify(list.find((x) => x.id === r.id)));
    },
    async remove(table, id) { this.data[table] = this.data[table].filter((x) => x.id !== id); this.persist(); },
    async saveSettings(s) { this.data.settings = s; this.persist(); return s; },
    async reset() { this.data = buildDemoData(); this.persist(); },
    async importAll(obj) { this.data = obj; if (!Array.isArray(this.data.productions)) this.data.productions = []; this.data.settings = mergeSettings(obj.settings); this.persist(); },
    async signOut() {}
  };

  const SupabaseStore = {
    label: 'En ligne',
    sb: null,
    async client() {
      if (this.sb) return this.sb;
      await loadScript(LIBS.supabase);
      if (!window.supabase || !window.supabase.createClient) throw new Error('Bibliothèque Supabase introuvable (' + LIBS.supabase + ')');
      this.sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
        auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
      return this.sb;
    },
    async init() {
      const sb = await this.client();
      const { data } = await sb.auth.getSession();
      if (location.search.includes('code=')) history.replaceState(null, '', location.pathname + (location.hash || '#/jour'));
      return { user: data.session ? data.session.user : null };
    },
    async sendLink(email) {
      const sb = await this.client();
      const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: location.origin + location.pathname } });
      if (error) throw error;
    },
    async signInPassword(email, password) {
      const sb = await this.client();
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    async changePassword(password) {
      const sb = await this.client();
      const { error } = await sb.auth.updateUser({ password });
      if (error) throw error;
    },
    async fetchAll(table, order) {
      const sb = await this.client(); const out = []; let from = 0;
      for (;;) {
        const { data, error } = await sb.from(table).select('*').order(order || 'created_at').range(from, from + 999);
        if (error) throw error;
        out.push(...data);
        if (data.length < 1000) break;
        from += 1000;
      }
      return out;
    },
    async loadAll() {
      const sb = await this.client();
      const [products, customers, orders, items, milestones, productions, settingsRes] = await Promise.all([
        this.fetchAll('products', 'nom'), this.fetchAll('customers', 'nom'), this.fetchAll('orders', 'date_retrait'),
        this.fetchAll('order_items', 'position'), this.fetchAll('milestones', 'debut_retrait'),
        // Table ajoutée le 30/11/2026 : l'appli reste utilisable si la base n'est pas encore à jour
        this.fetchAll('productions', 'date_debut').catch((e) => { console.warn('Parts réalisées indisponibles', e); return []; }),
        sb.from('settings').select('*').eq('id', 1)
      ]);
      if (settingsRes.error) throw settingsRes.error;
      if (!settingsRes.data.length) { const e = new Error('Ce compte n’est pas autorisé à utiliser l’appli.'); e.code = 'not_admin'; throw e; }
      return { products, customers, orders, items, milestones, productions, settings: mergeSettings(settingsRes.data[0].data) };
    },
    async saveOrder(order, items) {
      const sb = await this.client();
      const { data, error } = await sb.rpc('save_order', { p_order: order, p_items: items });
      if (error) throw error;
      const saved = Array.isArray(data) ? data[0] : data;
      const res = await sb.from('order_items').select('*').eq('order_id', saved.id).order('position');
      if (res.error) throw res.error;
      return { order: saved, items: res.data };
    },
    async updateOrder(id, patch) {
      const sb = await this.client();
      const { data, error } = await sb.from('orders').update(patch).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },
    async upsert(table, row) {
      const sb = await this.client();
      const r = Object.assign({}, row);
      if (r.id) {
        // Mise à jour : seules les colonnes fournies changent
        const id = r.id; delete r.id; delete r.created_at;
        const { data, error } = await sb.from(table).update(r).eq('id', id).select().single();
        if (error) throw error;
        return data;
      }
      delete r.id;
      const { data, error } = await sb.from(table).insert(r).select().single();
      if (error) throw error;
      return data;
    },
    async remove(table, id) {
      const sb = await this.client();
      const { error } = await sb.from(table).delete().eq('id', id);
      if (error) throw error;
    },
    async saveSettings(s) {
      const sb = await this.client();
      const { error } = await sb.from('settings').update({ data: s }).eq('id', 1);
      if (error) throw error;
      return s;
    },
    async sendOrderEmail(orderId) {
      const sb = await this.client();
      const { data, error } = await sb.functions.invoke('send-order-email', { body: { order_id: orderId, type: 'confirmation' } });
      if (!error) return data;
      // Erreur renvoyée par la fonction : on lit son code (ex. email_non_configure)
      let body = {}; const status = error.context && error.context.status;
      try { body = await error.context.json(); } catch (e) { /* réponse sans JSON */ }
      const e = new Error(body.detail || body.error || error.message || 'envoi impossible');
      e.code = body.error || (status === 404 ? 'fonction_absente' : 'erreur'); e.status = status;
      throw e;
    },
    async signOut() { const sb = await this.client(); await sb.auth.signOut(); }
  };

  const isOnline = CFG.MODE === 'supabase' && CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY;
  const store = isOnline ? SupabaseStore : DemoStore;

  /* ------------------------------------------------------------------
     État en mémoire
     ------------------------------------------------------------------ */
  const S = { products: [], customers: [], orders: [], items: [], milestones: [], productions: [], settings: mergeSettings(), user: null };
  const itemsOf = (orderId) => S.items.filter((i) => i.order_id === orderId).sort((a, b) => (a.position || 0) - (b.position || 0));
  const orderById = (id) => S.orders.find((o) => o.id === id);
  const productById = (id) => S.products.find((p) => p.id === id);
  const qtyOf = (orderId) => itemsOf(orderId).reduce((s, i) => s + Number(i.quantite || 0), 0);

  /* ------------------------------------------------------------------
     Règles métier : horaires, créneaux, capacité, temps forts
     ------------------------------------------------------------------ */
  const hoursFor = (d) => S.settings.horaires[weekday(d)] || { ouvert: false };
  const closureFor = (d) => (S.settings.fermetures || []).find((f) => f.debut && d >= f.debut && d <= (f.fin || f.debut));
  const isOpen = (d) => hoursFor(d).ouvert && !closureFor(d);
  const milestoneFor = (d) => S.milestones.find((m) => m.debut_retrait && d >= m.debut_retrait && d <= (m.fin_retrait || m.debut_retrait));
  const milestonesOrdering = (d) => S.milestones.filter((m) => m.debut_commandes && m.fin_commandes && d >= m.debut_commandes && d <= m.fin_commandes);
  const capacityFor = (d) => { const m = milestoneFor(d); return (m && Number(m.capacite_jour)) || Number(S.settings.capacite_jour) || 0; };
  const activeOrdersOn = (d, excludeId) => S.orders.filter((o) => o.date_retrait === d && o.statut !== 'annulee' && o.id !== excludeId);
  const cakesOn = (d, excludeId) => activeOrdersOn(d, excludeId).reduce((s, o) => s + qtyOf(o.id), 0);
  const slotCount = (d, t, excludeId) => activeOrdersOn(d, excludeId).filter((o) => o.creneau === t).length;

  /* ------------------------------------------------------------------
     Parts par recette
     Ophélie réalise un nombre de parts d'une recette (ex. 200 parts de
     fraisier), puis monte des gâteaux de tailles fixes (4, 6, 8 parts…).
     Les formats d'une même recette puisent dans les mêmes parts.
     ------------------------------------------------------------------ */
  const recetteKey = (r) => String(r || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const recetteOf = (p) => String((p && (p.recette || p.nom)) || '').trim();
  const partsOfProduct = (p) => Math.max(0, Math.round(Number(p && p.nb_parts) || 0));
  // Seuls les gâteaux comptent dans les parts : un individuel (1 part) se compte à l'unité
  const partsCounted = (p) => { const n = partsOfProduct(p); return n > 1 ? n : 0; };
  const recettesParts = () => [...new Map(S.products.filter((p) => partsCounted(p)).map((p) => [recetteKey(recetteOf(p)), recetteOf(p)])).values()].filter(Boolean).sort((a, b) => a.localeCompare(b));
  const recettesList = () => [...new Map(S.products.map((p) => [recetteKey(recetteOf(p)), recetteOf(p)])).values()].filter(Boolean).sort((a, b) => a.localeCompare(b));
  // Tailles proposées pour une recette (ex. [8, 4])
  const sizesOfRecette = (r) => [...new Set(S.products.filter((p) => p.actif && recetteKey(recetteOf(p)) === recetteKey(r)).map(partsCounted).filter((n) => n > 0))].sort((a, b) => b - a);
  // Parts réalisées couvrant une date pour une recette
  const productionFor = (r, d) => S.productions.find((x) => recetteKey(x.recette) === recetteKey(r) && d >= x.date_debut && d <= x.date_fin);
  // Lignes de commandes actives, avec leur recette et leurs parts
  function partsLines(filter, excludeId) {
    const out = [];
    S.orders.forEach((o) => {
      if (o.statut === 'annulee' || o.id === excludeId || !filter(o)) return;
      itemsOf(o.id).forEach((i) => {
        const p = i.product_id && productById(i.product_id); const n = partsCounted(p);
        if (p && n) out.push({ order: o, recette: recetteOf(p), size: n, qty: Number(i.quantite) || 0 });
      });
    });
    return out;
  }
  // Total et détail par taille ({ total: 16, sizes: { 8: 1, 4: 2 } })
  function partsSummary(lines) {
    const r = { total: 0, sizes: {} };
    lines.forEach((l) => { r.total += l.size * l.qty; r.sizes[l.size] = (r.sizes[l.size] || 0) + l.qty; });
    return r;
  }
  const partsDetail = (sizes) => Object.keys(sizes).map(Number).sort((a, b) => b - a)
    .map((n) => n === 1 ? `${sizes[n]} individuel${sizes[n] > 1 ? 's' : ''}` : `${sizes[n]} gâteau${sizes[n] > 1 ? 'x' : ''} de ${n} parts`).join(', ');
  // Parts commandées sur la période d'une production
  const partsUsed = (prod, excludeId) => partsSummary(partsLines((o) => o.date_retrait >= prod.date_debut && o.date_retrait <= prod.date_fin, excludeId)
    .filter((l) => recetteKey(l.recette) === recetteKey(prod.recette)));
  // « soit 23 gâteaux de 8 ou 46 de 4 »
  function possibleCakes(r, reste) {
    const sizes = sizesOfRecette(r).filter((n) => n > 1 && n <= reste);
    if (!sizes.length || reste <= 0) return '';
    return 'soit ' + sizes.map((n, i) => `${Math.floor(reste / n)}${i ? ' de ' + n : ` gâteau${Math.floor(reste / n) > 1 ? 'x' : ''} de ${n}`}`).join(' ou ');
  }
  const partsFromFormat = (f) => { const t = String(f || '').toLowerCase(); const m = t.match(/(\d+)\s*part/); return m ? Number(m[1]) : (/^individuel/.test(t.trim()) ? 1 : null); };
  const fmtTaille = (n) => Number(n) === 1 ? 'Individuel' : `${n} parts`;
  // Types de gâteau : liste de base + types déjà utilisés au catalogue
  const typesList = () => [...new Set([...CATEGORIES, ...S.products.map((p) => p.categorie).filter(Boolean)])];
  const taillesDefinies = (type) => !!(S.settings.tailles && Array.isArray(S.settings.tailles[type]));
  // Tailles d'un type : celles réglées, sinon celles déjà présentes au catalogue pour ce type
  const taillesOf = (type) => taillesDefinies(type) ? S.settings.tailles[type].slice()
    : [...new Set(S.products.filter((p) => (p.categorie || 'Autre') === type).map(partsOfProduct).filter((n) => n > 0))].sort((a, b) => a - b);
  function slotsFor(d) {
    const h = hoursFor(d);
    if (!h.ouvert || !h.debut || !h.fin) return [];
    const step = Math.max(5, Number(S.settings.creneau_minutes) || 30);
    const hasPause = h.pause_debut && h.pause_fin;
    const pd = hasPause ? timeToMin(h.pause_debut) : null;
    const pf = hasPause ? timeToMin(h.pause_fin) : null;
    const out = [];
    for (let m = timeToMin(h.debut); m < timeToMin(h.fin); m += step) {
      if (hasPause && m < pf && m + step > pd) continue; // créneau pendant la coupure du midi
      out.push(minToTime(m));
    }
    return out;
  }

  /* ------------------------------------------------------------------
     Interface : modale, confirmation, toast
     ------------------------------------------------------------------ */
  const modalEl = $('#modal'); const modalBox = $('#modal-box');
  let lastFocus = null;
  function openModal(title, bodyHtml, actionsHtml, onMount, opts) {
    lastFocus = document.activeElement;
    modalBox.classList.toggle('modal-wide', !!(opts && opts.wide));
    modalBox.innerHTML = `<h2 id="modal-title">${esc(title)}</h2><div class="modal-body">${bodyHtml}</div><div class="modal-actions">${actionsHtml}</div>`;
    modalEl.hidden = false;
    if (onMount) onMount(modalBox);
    const f = modalBox.querySelector('input, select, textarea, button.btn-primary, button.btn-dark, button');
    if (f) f.focus();
  }
  function closeModal() { modalEl.hidden = true; modalBox.innerHTML = ''; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  modalEl.addEventListener('click', (e) => { if (e.target === modalEl) closeModal(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modalEl.hidden) closeModal(); });
  function confirmDialog(title, message, okLabel, danger) {
    return new Promise((resolve) => {
      openModal(title, `<p style="margin:0">${message}</p>`,
        `<button class="btn" data-x="no">Retour</button><button class="btn ${danger ? 'btn-danger' : 'btn-dark'}" data-x="yes">${esc(okLabel)}</button>`,
        (box) => {
          box.querySelector('[data-x="no"]').onclick = () => { closeModal(); resolve(false); };
          box.querySelector('[data-x="yes"]').onclick = () => { closeModal(); resolve(true); };
        });
    });
  }
  let toastTimer;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  }
  async function guard(fn, errMsg) {
    try { return await fn(); }
    catch (e) { console.error(e); toast((errMsg || 'Action impossible') + (e && e.message ? ' : ' + e.message : '')); return undefined; }
  }
  function download(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }

  /* ------------------------------------------------------------------
     Emails aux clients
     Le modèle est partagé avec les fonctions Supabase qui envoient les
     emails : supabase/functions/_shared/email-template.js
     ------------------------------------------------------------------ */
  let emailTplPromise = null;
  const emailTpl = () => (emailTplPromise = emailTplPromise ||
    import('./supabase/functions/_shared/email-template.js?v=' + APP_VERSION).catch((e) => { emailTplPromise = null; throw e; }));
  const emailSettings = () => {
    const st = S.settings;
    return Object.assign({}, st, { lieux: st.lieux.map((l) => Object.assign({}, l, { adresse: lieuAdresse(l) })) });
  };
  async function buildOrderEmail(kind, o) {
    const tpl = await emailTpl();
    // Allergènes repris de la fiche catalogue de chaque gâteau
    const items = itemsOf(o.id).map((i) => { const p = i.product_id && productById(i.product_id); return Object.assign({}, i, { allergenes: p ? p.allergenes || '' : '' }); });
    return tpl.buildEmail(kind, o, items, emailSettings());
  }
  const mailtoHref = (to, mail) => `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.text)}`;

  // Aperçu de l'email (tel que le client le recevra)
  async function previewEmail(kind, o) {
    const mail = await guard(() => buildOrderEmail(kind, o), 'Aperçu impossible');
    if (!mail) return;
    openModal(kind === 'rappel' ? 'Aperçu du rappel' : 'Aperçu de la confirmation',
      `<p class="small muted" style="margin:0">Objet : <strong>${esc(mail.subject)}</strong></p>
       <iframe class="email-preview" title="Aperçu de l'email" sandbox></iframe>`,
      `<button class="btn btn-dark" data-x="close">Fermer</button>`,
      (box) => { box.querySelector('iframe').srcdoc = mail.html; box.querySelector('[data-x="close"]').onclick = closeModal; },
      { wide: true });
  }

  // Envoi de la confirmation : automatique si Supabase est configuré, sinon par la messagerie de l'appareil
  async function sendConfirmation(o, opts) {
    const quiet = opts && opts.quiet;
    if (!isEmail(o.client_email)) { toast('Ajoute l’email du client pour envoyer la confirmation'); return false; }
    if (isOnline) {
      try {
        const res = await store.sendOrderEmail(o.id);
        if (res && res.envoye_le) o.confirmation_envoyee_le = res.envoye_le;
        toast(`Confirmation envoyée à ${o.client_email}`);
        if (!quiet) router();
        return true;
      } catch (e) {
        console.error(e);
        if (e.code !== 'email_non_configure' && e.code !== 'fonction_absente') {
          toast('Email non envoyé : ' + e.message);
          return false;
        }
      }
    }
    return openMailFallback(o);
  }

  // Sans envoi automatique : l'email prérempli s'ouvre dans la messagerie de la tablette
  async function openMailFallback(o) {
    const mail = await guard(() => buildOrderEmail('confirmation', o), 'Email impossible à préparer');
    if (!mail) return false;
    return new Promise((resolve) => {
      openModal('Envoyer la confirmation',
        `<p style="margin:0">L’envoi automatique n’est pas encore configuré. Ouvre l’email prérempli dans ta messagerie, vérifie-le, puis envoie-le à <strong>${esc(o.client_email)}</strong>.</p>
         <p class="small muted" style="margin:0">Ensuite, appuie sur « C’est envoyé » pour le noter sur la commande.</p>`,
        `<button class="btn" data-x="cancel">Plus tard</button>
         <button class="btn" data-x="preview">Aperçu</button>
         <a class="btn btn-primary" data-x="open" href="${esc(mailtoHref(o.client_email, mail))}">Ouvrir dans ma messagerie</a>
         <button class="btn btn-dark" data-x="done">C’est envoyé</button>`,
        (box) => {
          box.querySelector('[data-x="cancel"]').onclick = () => { closeModal(); resolve(false); router(); };
          box.querySelector('[data-x="preview"]').onclick = () => { closeModal(); resolve(false); previewEmail('confirmation', o); };
          box.querySelector('[data-x="done"]').onclick = async () => {
            closeModal();
            const saved = await guard(() => store.updateOrder(o.id, { confirmation_envoyee_le: new Date().toISOString() }), 'Envoi non noté');
            if (saved) { Object.assign(o, saved); toast('Confirmation notée comme envoyée'); }
            resolve(!!saved); router();
          };
        });
    });
  }

  /* ------------------------------------------------------------------
     Navigation
     ------------------------------------------------------------------ */
  const NAV = [
    { route: 'jour', label: 'Journée', icon: 'day' },
    { route: 'commandes', label: 'Commandes', icon: 'list' },
    { route: 'planning', label: 'Planning', icon: 'calendar' },
    { route: 'catalogue', label: 'Catalogue', icon: 'cake' },
    { route: 'reglages', label: 'Réglages', icon: 'gear' }
  ];
  function renderChrome(active) {
    $('#rail-nav').innerHTML =
      `<a class="nav-link nav-new" href="#/nouvelle" ${active === 'nouvelle' ? 'aria-current="page"' : ''}>${icon('plus')}Nouvelle commande</a>` +
      NAV.map((n) => `<a class="nav-link" href="#/${n.route}" ${active === n.route ? 'aria-current="page"' : ''}>${icon(n.icon)}${n.label}</a>`).join('');
    $('#rail-foot').innerHTML = isOnline
      ? `Connectée : <strong>${esc(S.user && S.user.email)}</strong>`
      : `<strong>Mode démo</strong><br>Données d'exemple enregistrées dans ce navigateur.`;
    const tabs = [NAV[0], NAV[1], { route: 'nouvelle', label: 'Nouvelle', icon: 'plus', big: true }, NAV[2], NAV[3]];
    $('#tabbar').innerHTML = tabs.map((n) => n.big
      ? `<a class="tab-new" href="#/nouvelle" aria-label="Nouvelle commande" ${active === 'nouvelle' ? 'aria-current="page"' : ''}>${icon('plus')}</a>`
      : `<a class="tab" href="#/${n.route}" ${active === n.route ? 'aria-current="page"' : ''}>${icon(n.icon)}<span>${n.label}</span></a>`).join('');
    $('#topbar-settings').innerHTML = icon('gear');
    const titles = { jour: 'Journée', commandes: 'Commandes', nouvelle: 'Nouvelle commande', commande: 'Commande', modifier: 'Modifier', planning: 'Planning', catalogue: 'Catalogue', reglages: 'Réglages' };
    $('#topbar-title').textContent = titles[active] || 'Commandes';
  }

  function parseHash() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, query] = h.split('?');
    const parts = path.split('/').filter(Boolean);
    const params = new URLSearchParams(query || '');
    return { parts, params };
  }
  const view = $('#view');
  let leaveGuard = null; // fonction qui renvoie true si on peut quitter la page
  let currentHash = '';
  async function router() {
    if (leaveGuard && location.hash !== currentHash && !leaveGuard()) {
      const target = location.hash;
      history.replaceState(null, '', currentHash); // on reste sur le formulaire le temps de demander
      const ok = await confirmDialog('Quitter sans enregistrer ?', 'La commande en cours n’est pas enregistrée. Les informations saisies seront perdues.', 'Quitter sans enregistrer', true);
      if (ok) { leaveGuard = null; location.hash = target; }
      return;
    }
    leaveGuard = null;
    currentHash = location.hash;
    const { parts, params } = parseHash();
    const r = parts[0] || 'jour';
    document.body.classList.remove('has-mobile-bar');
    try {
      if (r === 'jour') { renderChrome('jour'); viewDay(params.get('d') || today()); }
      else if (r === 'commandes') { renderChrome('commandes'); viewOrders(params); }
      else if (r === 'nouvelle') { renderChrome('nouvelle'); viewOrderForm(null, params); }
      else if (r === 'commande' && parts[1] && parts[2] === 'modifier') { renderChrome('modifier'); viewOrderForm(parts[1], params); }
      else if (r === 'commande' && parts[1]) { renderChrome('commande'); viewOrderDetail(parts[1]); }
      else if (r === 'planning') { renderChrome('planning'); viewPlanning(params.get('s') || mondayOf(today())); }
      else if (r === 'catalogue') { renderChrome('catalogue'); viewCatalogue(params); }
      else if (r === 'reglages') { renderChrome('reglages'); viewSettings(); }
      else { location.hash = '#/jour'; return; }
    } catch (e) {
      console.error(e);
      view.innerHTML = `<div class="empty"><p>Cet écran n'a pas pu s'afficher : ${esc(e.message)}</p><a class="btn" href="#/jour">Revenir à la journée</a></div>`;
    }
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', router);
  const go = (hash) => { if (location.hash === hash) router(); else location.hash = hash; };

  /* ------------------------------------------------------------------
     Composants partagés
     ------------------------------------------------------------------ */
  const pill = (statut) => `<span class="pill st-${statut}">${esc(STATUTS[statut] ? STATUTS[statut].label : statut)}</span>`;
  const payTag = (o) => o.statut === 'annulee' ? '' : (o.paye ? `<span class="tag tag-paid">Payée</span>`
    : `<span class="tag tag-due">${acompteOf(o) > 0 ? 'Reste ' + eur(resteOf(o)) : 'À encaisser'}</span>`);
  const itemsSummary = (orderId) => itemsOf(orderId).map((i) => `${i.quantite} × ${i.libelle}`).join(', ');
  function bar(value, max) {
    const ratio = max > 0 ? value / max : 0;
    return `<div class="bar ${ratio > 1 ? 'over' : ''}" role="img" aria-label="${value} sur ${max}"><i style="width:${Math.min(100, Math.round(ratio * 100))}%"></i></div>`;
  }

  // Passage au statut suivant (avec encaissement si la commande est retirée sans avoir été payée)
  async function advance(orderId) {
    const o = orderById(orderId); if (!o) return;
    const next = STATUTS[o.statut] && STATUTS[o.statut].next; if (!next) return;
    if (next === 'retiree' && !o.paye) { openPayment(o, true); return; }
    await setStatus(o, next);
  }
  async function setStatus(o, statut, extra) {
    const saved = await guard(() => store.updateOrder(o.id, Object.assign({ statut }, extra || {})), 'Statut non enregistré');
    if (!saved) return;
    Object.assign(o, saved);
    toast(`${o.client_nom} : ${STATUTS[statut].label.toLowerCase()}`);
    router();
  }
  function openPayment(o, andCollect) {
    openModal(andCollect ? 'Encaisser et marquer retirée' : 'Encaisser la commande',
      `<p style="margin:0" class="muted">${esc(o.client_nom)}, commande ${esc(o.numero)}</p>
       <div class="pay-box" style="position:static"><span class="muted small">${acompteOf(o) > 0 ? `Reste à encaisser (total ${eur(o.total_ttc)}, acompte ${eur(acompteOf(o))} déjà versé)` : 'Montant à encaisser'}</span><span class="amount">${eur(resteOf(o))}</span></div>
       <div class="field"><span>Moyen de paiement</span>
         <div class="chips" id="pay-moyens">${MOYENS.map((m, i) => `<button type="button" class="chip" aria-pressed="${i === 0}" data-m="${esc(m)}">${esc(m)}</button>`).join('')}</div>
       </div>`,
      `<button class="btn" data-x="cancel">Retour</button>
       ${andCollect ? `<button class="btn" data-x="nopay">Retirée sans encaisser</button>` : ''}
       <button class="btn btn-dark" data-x="ok">${andCollect ? 'Encaisser et marquer retirée' : 'Encaisser'}</button>`,
      (box) => {
        let moyen = MOYENS[0];
        box.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => {
          moyen = b.dataset.m; box.querySelectorAll('[data-m]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        });
        box.querySelector('[data-x="cancel"]').onclick = closeModal;
        const nopay = box.querySelector('[data-x="nopay"]');
        if (nopay) nopay.onclick = () => { closeModal(); setStatus(o, 'retiree'); };
        box.querySelector('[data-x="ok"]').onclick = async () => {
          closeModal();
          const patch = { paye: true, moyen_paiement: moyen, paye_le: new Date().toISOString() };
          if (andCollect) await setStatus(o, 'retiree', patch);
          else {
            const saved = await guard(() => store.updateOrder(o.id, patch), 'Paiement non enregistré');
            if (saved) { const r = resteOf(Object.assign({}, o, { paye: false })); Object.assign(o, saved); toast(`Encaissé : ${eur(r)}`); router(); }
          }
        };
      });
  }

  /* ------------------------------------------------------------------
     Écran : Journée
     ------------------------------------------------------------------ */
  function viewDay(d) {
    const orders = S.orders.filter((o) => o.date_retrait === d)
      .sort((a, b) => (a.creneau || '99').localeCompare(b.creneau || '99') || a.client_nom.localeCompare(b.client_nom));
    const active = orders.filter((o) => o.statut !== 'annulee');
    const cakes = active.reduce((s, o) => s + qtyOf(o.id), 0);
    const capa = capacityFor(d);
    const todo = active.filter((o) => o.statut === 'recue' || o.statut === 'preparation').length;
    const ready = active.filter((o) => o.statut === 'prete').length;
    const toCollect = active.filter((o) => !o.paye && o.statut !== 'retiree').reduce((s, o) => s + resteOf(o), 0);
    const rel = relDay(d);
    const closure = closureFor(d); const h = hoursFor(d); const m = milestoneFor(d);
    const ordering = milestonesOrdering(today());

    let banners = '';
    if (closure) banners += `<div class="banner warn">${icon('alert')}<div>Fermé : ${esc(closure.libelle || 'fermeture exceptionnelle')}.</div></div>`;
    else if (!h.ouvert) banners += `<div class="banner warn">${icon('alert')}<div>Jour de fermeture habituel.</div></div>`;
    if (m) banners += `<div class="banner">${icon('cake')}<div><strong>${esc(m.nom)}</strong> : capacité du jour portée à ${capa} gâteaux.</div></div>`;
    if (d === today()) ordering.forEach((mo) => {
      banners += `<div class="banner">${icon('info')}<div>Commandes <strong>${esc(mo.nom)}</strong> ouvertes jusqu'au ${fmtDay(mo.fin_commandes, { day: 'numeric', month: 'long' })}.</div></div>`;
    });

    // Production du jour : parts par recette (gâteaux du catalogue) + autres gâteaux à l'unité
    const byRecette = new Map();
    partsLines((o) => o.date_retrait === d).forEach((l) => {
      const k = recetteKey(l.recette); if (!byRecette.has(k)) byRecette.set(k, { recette: l.recette, lines: [] });
      byRecette.get(k).lines.push(l);
    });
    const recetteRows = [...byRecette.values()].map((g) => {
      const sum = partsSummary(g.lines); const pr = productionFor(g.recette, d);
      const used = pr ? partsUsed(pr) : null;
      return { recette: g.recette, sum, pr, used };
    }).sort((a, b) => b.sum.total - a.sum.total);
    const other = {};
    active.forEach((o) => itemsOf(o.id).forEach((i) => {
      const p = i.product_id && productById(i.product_id); if (p && partsCounted(p)) return;
      const k = i.libelle + (i.format ? ` (${i.format})` : ''); other[k] = (other[k] || 0) + Number(i.quantite);
    }));
    const otherRows = Object.entries(other).sort((a, b) => b[1] - a[1]);

    // Frise par créneau
    const groups = new Map();
    orders.forEach((o) => { const k = o.creneau || ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o); });
    const timeline = [...groups.entries()].map(([t, list]) => `
      <section class="slot" aria-label="${t ? 'Créneau ' + fmtTime(t) : 'Sans créneau'}">
        <div class="slot-time ${t ? '' : 'none'}">${t ? esc(fmtTime(t)) : 'Sans créneau'}</div>
        <div class="slot-orders">${list.map(ticket).join('')}</div>
      </section>`).join('');

    view.innerHTML = `
      <div class="page-head">
        <div>
          <h1 class="day-title"><small>${rel ? esc(rel) : '&nbsp;'}</small>${esc(fmtDay(d))}</h1>
        </div>
        <div class="page-actions">
          <div class="day-nav">
            <a class="icon-btn" href="#/jour?d=${addDays(d, -1)}" aria-label="Jour précédent">${icon('left')}</a>
            <a class="btn btn-sm ${d === today() ? 'btn-primary' : ''}" href="#/jour?d=${today()}">Aujourd'hui</a>
            <a class="btn btn-sm ${d === addDays(today(), 1) ? 'btn-primary' : ''}" href="#/jour?d=${addDays(today(), 1)}">Demain</a>
            <a class="icon-btn" href="#/jour?d=${addDays(d, 1)}" aria-label="Jour suivant">${icon('right')}</a>
          </div>
          <label class="sr" for="day-pick">Choisir une date</label>
          <input type="date" id="day-pick" value="${d}" style="width:auto;min-height:40px">
        </div>
      </div>
      ${banners}
      <div class="day-stats">
        <div class="stat"><b>${active.length}</b><span>commande${active.length > 1 ? 's' : ''}</span></div>
        <div class="stat"><b>${todo}</b><span>à préparer</span></div>
        <div class="stat"><b>${ready}</b><span>prête${ready > 1 ? 's' : ''} à retirer</span></div>
        <div class="stat"><b class="num">${eur(toCollect)}</b><span>à encaisser</span></div>
        <div class="stat capacity"><b>${cakes}<span class="muted" style="font-size:18px;font-weight:700"> / ${capa}</span></b>${bar(cakes, capa)}<span>gâteaux sur la capacité du jour</span></div>
      </div>
      <div class="day-grid">
        <div class="timeline">
          ${orders.length ? timeline : `<div class="empty"><p>Aucune commande à retirer ce jour-là.</p><a class="btn btn-primary" href="#/nouvelle?d=${d}">${icon('plus')}Nouvelle commande pour ce jour</a></div>`}
        </div>
        <aside class="aside-box" aria-label="Production du jour">
          <h2>À produire</h2>
          ${recetteRows.length || otherRows.length ? `<ul class="prod-list">
            ${recetteRows.map((r) => `<li class="prod-parts"><span><strong>${esc(r.recette)}</strong>
                <small>${esc(partsDetail(r.sum.sizes))}</small>
                ${r.pr ? `<small class="${r.used.total > r.pr.parts ? 'over' : ''}">${r.used.total}/${r.pr.parts} parts commandées${r.pr.date_debut !== r.pr.date_fin ? ' sur la période' : ''}, reste ${Math.max(0, r.pr.parts - r.used.total)}</small>` : ''}</span>
              <b>${r.sum.total}<small> parts</small></b></li>`).join('')}
            ${otherRows.map(([k, q]) => `<li><span>${esc(k)}</span><b>${q}</b></li>`).join('')}
          </ul>` : '<p class="muted small" style="margin:0">Rien à produire pour cette date.</p>'}
          <a class="small no-print" href="#/planning?s=${mondayOf(d)}">Parts réalisées et restes</a>
        </aside>
      </div>`;

    $('#day-pick').onchange = (e) => { if (e.target.value) go('#/jour?d=' + e.target.value); };
    view.querySelectorAll('[data-advance]').forEach((b) => b.onclick = () => advance(b.dataset.advance));
    view.querySelectorAll('.ticket[data-open]').forEach((el) => el.onclick = (e) => {
      if (e.target.closest('button, a')) return;
      go('#/commande/' + el.dataset.open);
    });
  }
  function ticket(o) {
    const st = STATUTS[o.statut] || {};
    const its = itemsOf(o.id);
    return `
      <article class="ticket is-${o.statut}" data-open="${o.id}">
        <div class="ticket-head">
          <a class="ticket-name" href="#/commande/${o.id}">${esc(o.client_nom)}</a>
          ${o.type === 'pro' ? '<span class="tag tag-pro">Pro</span>' : ''}
          <span class="ticket-num">${esc(o.numero || '')}</span>
          ${pill(o.statut)}
        </div>
        <ul class="ticket-items">${its.map((i) => `<li><b>${i.quantite} ×</b>${esc(i.libelle)}${i.format ? ` <span class="muted">(${esc(i.format)})</span>` : ''}</li>`).join('')}</ul>
        ${o.message_gateau ? `<div class="ticket-note">Sur le gâteau : « ${esc(o.message_gateau)} »</div>` : ''}
        ${o.allergies ? `<div class="ticket-note allergy">Allergies : ${esc(o.allergies)}</div>` : ''}
        <div class="ticket-foot">
          <span class="total">${eur(o.total_ttc)}</span>
          ${payTag(o)}
          ${o.client_tel ? `<span class="muted small">${esc(o.client_tel)}</span>` : ''}
          ${st.next ? `<button type="button" class="btn btn-sm ${o.statut === 'prete' ? 'btn-dark' : 'btn-primary'}" data-advance="${o.id}">${esc(st.action)}</button>` : ''}
        </div>
      </article>`;
  }

  /* ------------------------------------------------------------------
     Écran : Commandes (recherche, filtres, export)
     ------------------------------------------------------------------ */
  const ordersFilter = { q: '', periode: 'avenir', statut: 'toutes' };
  function filteredOrders() {
    const t = today(); const q = ordersFilter.q.trim().toLowerCase();
    return S.orders.filter((o) => {
      if (ordersFilter.periode === 'avenir' && o.date_retrait < t) return false;
      if (ordersFilter.periode === 'passees' && o.date_retrait >= t) return false;
      if (ordersFilter.statut !== 'toutes' && o.statut !== ordersFilter.statut) return false;
      if (q) {
        const hay = [o.client_nom, o.client_tel, o.client_email, o.numero, itemsSummary(o.id)].join(' ').toLowerCase().replace(/\s+/g, ' ');
        const qq = q.replace(/\s+/g, ' ');
        if (!hay.includes(qq) && !String(o.client_tel || '').replace(/\D/g, '').includes(q.replace(/\D/g, '') || '§')) return false;
      }
      return true;
    }).sort((a, b) => {
      const dir = ordersFilter.periode === 'passees' ? -1 : 1;
      return dir * (a.date_retrait.localeCompare(b.date_retrait) || (a.creneau || '99').localeCompare(b.creneau || '99'));
    });
  }
  function viewOrders(params) {
    if (params.get('statut')) ordersFilter.statut = params.get('statut');
    view.innerHTML = `
      <div class="page-head">
        <div><h1>Commandes</h1><p id="orders-count"></p></div>
        <div class="page-actions">
          <button class="btn" id="export-csv">${icon('download')}Exporter (Excel)</button>
          <a class="btn btn-primary" href="#/nouvelle">${icon('plus')}Nouvelle commande</a>
        </div>
      </div>
      <div class="toolbar">
        <label class="search"><span class="sr">Rechercher</span>${icon('search')}
          <input type="search" id="q" placeholder="Nom, téléphone, n° de commande, gâteau" value="${esc(ordersFilter.q)}"></label>
        <div class="segmented" role="group" aria-label="Période">
          ${[['avenir', 'À venir'], ['passees', 'Passées'], ['toutes', 'Toutes']].map(([k, l]) => `<button type="button" data-periode="${k}" aria-pressed="${ordersFilter.periode === k}">${l}</button>`).join('')}
        </div>
      </div>
      <div class="chips" style="margin-bottom:18px" role="group" aria-label="Statut">
        ${[['toutes', 'Tous les statuts'], ...Object.entries(STATUTS).map(([k, v]) => [k, v.label])].map(([k, l]) => `<button type="button" class="chip" data-statut="${k}" aria-pressed="${ordersFilter.statut === k}">${esc(l)}</button>`).join('')}
      </div>
      <div id="orders-list"></div>`;
    const renderList = () => {
      const list = filteredOrders();
      $('#orders-count').textContent = `${list.length} commande${list.length > 1 ? 's' : ''}`;
      if (!list.length) {
        $('#orders-list').innerHTML = `<div class="empty"><p>Aucune commande ne correspond à ces filtres.</p><a class="btn btn-primary" href="#/nouvelle">${icon('plus')}Nouvelle commande</a></div>`;
        return;
      }
      let lastDay = null; const rows = [];
      list.forEach((o) => {
        if (o.date_retrait !== lastDay) {
          lastDay = o.date_retrait;
          rows.push(`<tr class="group-row"><td colspan="6">${esc((relDay(o.date_retrait) ? relDay(o.date_retrait) + ', ' : '') + fmtDay(o.date_retrait, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</td></tr>`);
        }
        rows.push(`<tr data-open="${o.id}" tabindex="0">
          <td class="num cell-strong">${esc(fmtTime(o.creneau) || '–')}</td>
          <td><span class="cell-strong">${esc(o.client_nom)}</span>${o.type === 'pro' ? ' <span class="tag tag-pro">Pro</span>' : ''}<div class="muted small">${esc(o.numero || '')}</div></td>
          <td class="hide-sm">${esc(itemsSummary(o.id))}</td>
          <td class="right num cell-strong">${eur(o.total_ttc)}</td>
          <td class="hide-sm">${payTag(o)}</td>
          <td>${pill(o.statut)}</td>
        </tr>`);
      });
      $('#orders-list').innerHTML = `<div class="table-wrap"><table class="list">
        <thead><tr><th>Retrait</th><th>Client</th><th class="hide-sm">Gâteaux</th><th class="right">Total TTC</th><th class="hide-sm">Paiement</th><th>Statut</th></tr></thead>
        <tbody>${rows.join('')}</tbody></table></div>`;
      $$('#orders-list [data-open]').forEach((tr) => {
        tr.onclick = () => go('#/commande/' + tr.dataset.open);
        tr.onkeydown = (e) => { if (e.key === 'Enter') go('#/commande/' + tr.dataset.open); };
      });
    };
    $('#q').oninput = (e) => { ordersFilter.q = e.target.value; renderList(); };
    $$('[data-periode]').forEach((b) => b.onclick = () => { ordersFilter.periode = b.dataset.periode; $$('[data-periode]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); renderList(); });
    $$('[data-statut]').forEach((b) => b.onclick = () => { ordersFilter.statut = b.dataset.statut; $$('[data-statut]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))); renderList(); });
    $('#export-csv').onclick = () => exportCsv(filteredOrders());
    renderList();
  }
  function exportCsv(list) {
    const dec = (n) => (Number(n) || 0).toFixed(2).replace('.', ',');
    const cell = (v) => { const s = String(v == null ? '' : v); return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
    const head = ['Numéro', 'Date de retrait', 'Créneau', 'Statut', 'Client', 'Téléphone', 'Email', 'Type', 'Canal', 'Gâteaux', 'Nb gâteaux', 'Total HT', 'TVA', 'Total TTC', 'Acompte', 'Moyen de l’acompte', 'Reste à payer', 'Payée', 'Moyen de paiement', 'Confirmation envoyée le', 'Message sur le gâteau', 'Allergies', 'Notes', 'Créée le'];
    const rows = list.map((o) => [o.numero, fmtShort(o.date_retrait), o.creneau, STATUTS[o.statut] ? STATUTS[o.statut].label : o.statut, o.client_nom, o.client_tel, o.client_email,
      o.type === 'pro' ? 'Professionnel' : 'Particulier', CANAUX[o.canal] || o.canal, itemsSummary(o.id), qtyOf(o.id),
      dec(o.total_ht), dec(o.total_tva), dec(o.total_ttc), dec(acompteOf(o)), acompteOf(o) > 0 ? o.acompte_moyen : '', dec(o.statut === 'annulee' ? 0 : resteOf(o)),
      o.paye ? 'Oui' : 'Non', o.moyen_paiement, fmtDateTime(o.confirmation_envoyee_le), o.message_gateau, o.allergies, o.notes, fmtDateTime(o.created_at)]);
    const csv = '﻿' + [head, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
    download(`commandes-${today()}.csv`, csv, 'text/csv;charset=utf-8');
    toast(`${list.length} commande${list.length > 1 ? 's' : ''} exportée${list.length > 1 ? 's' : ''}`);
  }

  /* ------------------------------------------------------------------
     Écran : Nouvelle commande / Modifier
     ------------------------------------------------------------------ */
  function newDraft() {
    return { id: null, customer_id: null, client_nom: '', client_tel: '', client_email: '', societe: '', type: 'particulier', canal: 'telephone',
      date_retrait: '', creneau: '', message_gateau: '', allergies: '', notes: '', paye: false, moyen_paiement: '', lines: [], dirty: false,
      lieu_retrait: 'boutique', acompte: false, acompte_montant: Number(S.settings.acompte_defaut) || 0, acompte_moyen: MOYENS_ACOMPTE[0], acompte_le: null,
      envoyer_confirmation: true };
  }
  function draftFromOrder(o, asCopy) {
    const d = newDraft();
    Object.assign(d, {
      id: asCopy ? null : o.id, customer_id: o.customer_id, client_nom: o.client_nom, client_tel: o.client_tel || '', client_email: o.client_email || '',
      type: o.type || 'particulier', canal: o.canal || 'telephone',
      date_retrait: asCopy ? '' : o.date_retrait, creneau: asCopy ? '' : (o.creneau || ''),
      message_gateau: asCopy ? '' : (o.message_gateau || ''), allergies: o.allergies || '', notes: asCopy ? '' : (o.notes || ''),
      paye: asCopy ? false : !!o.paye, moyen_paiement: asCopy ? '' : (o.moyen_paiement || ''), statut: asCopy ? 'recue' : o.statut, paye_le: asCopy ? null : o.paye_le,
      lieu_retrait: o.lieu_retrait || 'boutique', envoyer_confirmation: !!asCopy
    });
    if (!asCopy && acompteOf(o) > 0) Object.assign(d, { acompte: true, acompte_montant: acompteOf(o), acompte_moyen: o.acompte_moyen || MOYENS_ACOMPTE[0], acompte_le: o.acompte_le || null });
    const c = S.customers.find((x) => x.id === o.customer_id); if (c) d.societe = c.societe || '';
    d.lines = itemsOf(o.id).map((i) => {
      const p = i.product_id && productById(i.product_id);
      // Copie : prix du catalogue actuel. Modification : prix enregistré conservé.
      const base = (asCopy && p) ? lineFromProduct(p, d.type) : { unit_ttc: Number(i.prix_unitaire_ttc), unit_ht: Number(i.prix_unitaire_ht), tva: Number(i.tva) };
      return { key: uid(), product_id: i.product_id || null, libelle: i.libelle, format: i.format || '', quantite: Number(i.quantite), custom: !p, ...base };
    });
    return d;
  }

  function viewOrderForm(orderId, params) {
    let draft;
    if (orderId) {
      const o = orderById(orderId);
      if (!o) { view.innerHTML = `<div class="empty"><p>Cette commande n'existe plus.</p><a class="btn" href="#/commandes">Voir les commandes</a></div>`; return; }
      draft = draftFromOrder(o, false);
    } else if (params.get('copie') && orderById(params.get('copie'))) {
      draft = draftFromOrder(orderById(params.get('copie')), true);
    } else {
      draft = newDraft();
      draft.date_retrait = params.get('d') || '';
    }
    const isEdit = !!draft.id;
    let catFilter = 'toutes'; let prodSearch = ''; let showErrors = false;

    view.innerHTML = `
      <div class="page-head">
        <div><h1>${isEdit ? 'Modifier la commande' : 'Nouvelle commande'}</h1>${isEdit ? `<p>${esc(orderById(orderId).numero)}</p>` : '<p>Cinq étapes : client, retrait, gâteaux, détails, acompte.</p>'}</div>
        ${isEdit ? `<div class="page-actions"><a class="btn" href="#/commande/${draft.id}">Retour sans enregistrer</a></div>` : ''}
      </div>
      <form class="order-form" id="order-form" novalidate>
        <div>
          <section class="step">
            <div class="step-head"><span class="step-num">1</span><h2>Client</h2></div>
            <div style="display:grid;gap:14px">
              <div class="segmented" role="group" aria-label="Type de client">
                <button type="button" data-type="particulier">Particulier</button>
                <button type="button" data-type="pro">Professionnel</button>
              </div>
              <div class="field" id="f-nom"><span>Nom du client <span class="req">*</span> <span class="hint" id="client-link"></span></span>
                <input type="text" id="client_nom" autocomplete="off" placeholder="Nom ou téléphone d’un client" value="${esc(draft.client_nom)}">
                <ul class="suggest" id="suggest" hidden></ul>
              </div>
              <div class="field" id="f-societe" hidden><span>Société</span><input type="text" id="societe" value="${esc(draft.societe)}"></div>
              <div class="grid-2">
                <label class="field"><span>Téléphone</span><input type="tel" id="client_tel" value="${esc(draft.client_tel)}" inputmode="tel"></label>
                <label class="field" id="f-email"><span>Email <span class="req">*</span> <span class="hint">pour la confirmation</span></span><input type="email" id="client_email" value="${esc(draft.client_email)}" inputmode="email" autocomplete="off"><span class="error-text" id="err-email" hidden>Indique un email valide, par exemple prenom@exemple.fr.</span></label>
              </div>
              <label class="field"><span>Commande reçue par</span>
                <select id="canal">${Object.entries(CANAUX).map(([k, l]) => `<option value="${k}" ${draft.canal === k ? 'selected' : ''}>${l}</option>`).join('')}</select>
              </label>
            </div>
          </section>

          <section class="step">
            <div class="step-head"><span class="step-num">2</span><h2>Retrait</h2></div>
            <div class="day-chips" id="day-chips" aria-label="Raccourcis de date"></div>
            <div class="grid-2" style="margin-bottom:14px">
              <label class="field" id="f-date"><span>Date de retrait <span class="req">*</span></span><input type="date" id="date_retrait" value="${esc(draft.date_retrait)}"></label>
            </div>
            <div class="label" style="margin-bottom:8px">Créneau</div>
            <div id="slots"></div>
          </section>

          <section class="step">
            <div class="step-head"><span class="step-num">3</span><h2>Gâteaux</h2></div>
            <div class="toolbar" style="margin-bottom:8px">
              <label class="search"><span class="sr">Chercher un gâteau</span>${icon('search')}<input type="search" id="prod-q" placeholder="Chercher un gâteau"></label>
            </div>
            <div class="chips" id="cat-chips"></div>
            <div class="catalog-pick" id="catalog-pick"></div>
            <div id="custom-lines" style="display:grid;gap:8px;margin-top:8px"></div>
            <button type="button" class="btn btn-ghost" id="add-custom" style="margin-top:8px">${icon('plus')}Ajouter un gâteau sur mesure</button>
            <div class="error-text" id="err-lines" hidden>Ajoute au moins un gâteau.</div>
          </section>

          <section class="step">
            <div class="step-head"><span class="step-num">4</span><h2>Détails</h2></div>
            <div style="display:grid;gap:14px">
              <label class="field"><span>Message à écrire sur le gâteau</span><input type="text" id="message_gateau" value="${esc(draft.message_gateau)}" placeholder="Ex. Joyeux anniversaire Léa"></label>
              <label class="field"><span>Allergies ou régime</span><input type="text" id="allergies" value="${esc(draft.allergies)}" placeholder="Ex. sans fruits à coque"></label>
              <label class="field"><span>Notes internes <span class="hint">visibles seulement par toi</span></span><textarea id="notes">${esc(draft.notes)}</textarea></label>
            </div>
          </section>

          <section class="step">
            <div class="step-head"><span class="step-num">5</span><h2>Acompte</h2></div>
            <div style="display:grid;gap:14px">
              <label class="check"><input type="checkbox" id="acompte" ${draft.acompte ? 'checked' : ''}>Un acompte a été versé</label>
              <div class="grid-2" id="f-acompte" ${draft.acompte ? '' : 'hidden'}>
                <label class="field" id="f-acompte-montant"><span>Montant de l’acompte</span>
                  <span class="input-suffix"><input type="number" id="acompte_montant" min="0" step="0.01" inputmode="decimal" value="${esc(draft.acompte_montant)}"><span aria-hidden="true">€</span></span>
                  <span class="error-text" id="err-acompte" hidden></span></label>
                <label class="field"><span>Payé par</span>
                  <select id="acompte_moyen">${MOYENS_ACOMPTE.map((m) => `<option ${draft.acompte_moyen === m ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
              </div>
              <label class="check"><input type="checkbox" id="paye" ${draft.paye ? 'checked' : ''}>Déjà payée en totalité</label>
              <label class="field" id="f-moyen" ${draft.paye ? '' : 'hidden'}><span>Moyen de paiement</span>
                <select id="moyen_paiement">${MOYENS.map((m) => `<option ${draft.moyen_paiement === m ? 'selected' : ''}>${m}</option>`).join('')}</select>
              </label>
              <label class="check confirm-check"><input type="checkbox" id="envoyer_confirmation" ${draft.envoyer_confirmation ? 'checked' : ''}>${isEdit ? 'Renvoyer la confirmation par email au client' : 'Envoyer la confirmation par email au client'}</label>
            </div>
          </section>
        </div>
        <aside class="recap" id="recap" aria-live="polite"></aside>
      </form>
      <div class="mobile-bar"><div class="total" id="mb-total"></div><button type="button" class="btn btn-dark" id="mb-save">Enregistrer</button></div>`;

    const form = $('#order-form');
    const markDirty = () => { draft.dirty = true; };
    leaveGuard = () => !draft.dirty;

    // --- Étape 1 : client
    const renderType = () => {
      $$('[data-type]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.type === draft.type)));
      $('#f-societe').hidden = draft.type !== 'pro';
    };
    $$('[data-type]').forEach((b) => b.onclick = () => {
      if (draft.type === b.dataset.type) return;
      draft.type = b.dataset.type; markDirty();
      draft.lines.forEach((l) => { if (!l.custom) { const p = productById(l.product_id); if (p) Object.assign(l, lineFromProduct(p, draft.type)); } });
      renderType(); renderProducts(); renderCustom(); renderRecap();
    });
    const renderClientLink = () => {
      $('#client-link').textContent = draft.customer_id ? 'client déjà connu' : (draft.client_nom.trim() ? 'nouveau client, il sera enregistré' : '');
    };
    const showSuggest = () => {
      const q = draft.client_nom.trim().toLowerCase(); const qd = q.replace(/\D/g, '');
      const ul = $('#suggest');
      if (q.length < 2 || draft.customer_id) { ul.hidden = true; return; }
      const found = S.customers.filter((c) => c.nom.toLowerCase().includes(q) || (qd.length >= 3 && String(c.telephone || '').replace(/\D/g, '').includes(qd))).slice(0, 6);
      if (!found.length) { ul.hidden = true; return; }
      ul.innerHTML = found.map((c) => `<li><button type="button" data-cust="${c.id}"><span><strong>${esc(c.nom)}</strong>${c.type === 'pro' ? ' <span class="tag tag-pro">Pro</span>' : ''}</span><span class="muted small">${esc(c.telephone || c.email || '')}</span></button></li>`).join('');
      ul.hidden = false;
      ul.querySelectorAll('[data-cust]').forEach((b) => b.onclick = () => {
        const c = S.customers.find((x) => x.id === b.dataset.cust);
        Object.assign(draft, { customer_id: c.id, client_nom: c.nom, client_tel: c.telephone || '', client_email: c.email || '', societe: c.societe || '' });
        if (c.type !== draft.type) { $(`[data-type="${c.type}"]`).click(); }
        $('#client_nom').value = c.nom; $('#client_tel').value = draft.client_tel; $('#client_email').value = draft.client_email; $('#societe').value = draft.societe;
        ul.hidden = true; markDirty(); renderClientLink(); renderRecap();
      });
    };
    $('#client_nom').oninput = (e) => { draft.client_nom = e.target.value; draft.customer_id = null; markDirty(); showSuggest(); renderClientLink(); renderRecap(); };
    $('#client_nom').onblur = () => setTimeout(() => { const ul = $('#suggest'); if (ul) ul.hidden = true; }, 200);
    $('#client_nom').onfocus = showSuggest;
    ['client_tel', 'client_email', 'societe', 'message_gateau', 'allergies', 'notes'].forEach((k) => {
      $('#' + k).oninput = (e) => { draft[k] = e.target.value; markDirty(); if (k === 'client_tel') showSuggestByTel(); };
    });
    const showSuggestByTel = () => {
      if (draft.customer_id || draft.client_nom.trim()) return;
      const qd = draft.client_tel.replace(/\D/g, '');
      if (qd.length < 6) return;
      const c = S.customers.find((x) => String(x.telephone || '').replace(/\D/g, '') === qd);
      if (c) { draft.client_nom = c.nom; $('#client_nom').value = c.nom; showSuggest(); }
    };
    $('#canal').onchange = (e) => { draft.canal = e.target.value; markDirty(); };
    $('#client_email').addEventListener('input', () => { if (showErrors) validate(); renderRecap(); });
    $('#acompte').onchange = (e) => {
      draft.acompte = e.target.checked; $('#f-acompte').hidden = !draft.acompte;
      if (draft.acompte && !(Number(draft.acompte_montant) > 0)) { draft.acompte_montant = Number(S.settings.acompte_defaut) || 0; $('#acompte_montant').value = draft.acompte_montant; }
      if (draft.acompte) $('#acompte_montant').focus();
      markDirty(); if (showErrors) validate(); renderRecap();
    };
    $('#acompte_montant').oninput = (e) => { draft.acompte_montant = round2(num(e.target.value, 0)); markDirty(); if (showErrors) validate(); renderRecap(); };
    $('#acompte_moyen').onchange = (e) => { draft.acompte_moyen = e.target.value; markDirty(); };
    $('#envoyer_confirmation').onchange = (e) => { draft.envoyer_confirmation = e.target.checked; };
    $('#paye').onchange = (e) => { draft.paye = e.target.checked; $('#f-moyen').hidden = !draft.paye; if (draft.paye && !draft.moyen_paiement) draft.moyen_paiement = MOYENS[0]; markDirty(); renderRecap(); };
    $('#moyen_paiement').onchange = (e) => { draft.moyen_paiement = e.target.value; markDirty(); };

    // --- Étape 2 : date et créneau
    const renderDayChips = () => {
      const start = today(); const chips = [];
      for (let i = 0; i < 14; i++) {
        const d = addDays(start, i); const open = isOpen(d);
        const cakes = cakesOn(d, draft.id); const capa = capacityFor(d);
        const label = i === 0 ? "Auj." : i === 1 ? 'Demain' : cap(parseDate(d).toLocaleDateString('fr-FR', { weekday: 'short' }));
        chips.push(`<button type="button" class="day-chip ${open ? '' : 'closed'} ${open && cakes >= capa ? 'full' : ''}" data-day="${d}" aria-pressed="${draft.date_retrait === d}">
          <strong>${esc(label)} ${parseDate(d).getDate()}</strong><span>${open ? `${cakes} / ${capa}` : 'Fermé'}</span></button>`);
      }
      $('#day-chips').innerHTML = chips.join('');
      $$('#day-chips [data-day]').forEach((b) => b.onclick = () => { setDate(b.dataset.day); });
    };
    const setDate = (d) => {
      draft.date_retrait = d; $('#date_retrait').value = d; markDirty();
      if (draft.creneau && !slotsFor(d).includes(draft.creneau)) draft.creneau = '';
      renderDayChips(); renderSlots(); renderProducts(); renderRecap();
    };
    $('#date_retrait').min = isEdit ? '' : today();
    $('#date_retrait').onchange = (e) => setDate(e.target.value);
    const renderSlots = () => {
      const d = draft.date_retrait; const box = $('#slots');
      if (!d) { box.innerHTML = '<p class="muted small" style="margin:0">Choisis d’abord une date.</p>'; return; }
      const slots = slotsFor(d);
      if (draft.creneau && !slots.includes(draft.creneau)) slots.push(draft.creneau);
      slots.sort();
      const max = Number(S.settings.max_commandes_creneau) || 0;
      if (!slots.length) { box.innerHTML = `<p class="muted small" style="margin:0">Aucun créneau : la boutique est fermée ce jour-là. Tu peux quand même enregistrer la commande sans créneau.</p>`; return; }
      box.innerHTML = `<div class="slot-grid">${slots.map((t) => {
        const n = slotCount(d, t, draft.id);
        return `<button type="button" class="slot-btn ${max && n >= max ? 'full' : ''}" data-slot="${t}" aria-pressed="${draft.creneau === t}"><strong>${fmtTime(t)}</strong><span>${n} / ${max}</span></button>`;
      }).join('')}<button type="button" class="slot-btn" data-slot="" aria-pressed="${!draft.creneau}"><strong>Libre</strong><span>sans heure</span></button></div>`;
      box.querySelectorAll('[data-slot]').forEach((b) => b.onclick = () => { draft.creneau = b.dataset.slot; markDirty(); renderSlots(); renderRecap(); });
    };

    // --- Étape 3 : gâteaux du catalogue
    const lineFor = (pid) => draft.lines.find((l) => l.product_id === pid && !l.custom);
    const setQty = (pid, q) => {
      const p = productById(pid); let l = lineFor(pid);
      if (q <= 0) { draft.lines = draft.lines.filter((x) => x !== l); }
      else if (l) l.quantite = q;
      else draft.lines.push(Object.assign({ key: uid(), product_id: pid, libelle: p.nom, format: p.format || '', quantite: q, custom: false }, lineFromProduct(p, draft.type)));
      markDirty(); renderProducts(); renderRecap();
    };
    const renderCatChips = () => {
      const cats = [...new Set(S.products.filter((p) => p.actif).map((p) => p.categorie || 'Autre'))];
      $('#cat-chips').innerHTML = [['toutes', 'Tous'], ...cats.map((c) => [c, c])]
        .map(([k, l]) => `<button type="button" class="chip" data-cat="${esc(k)}" aria-pressed="${catFilter === k}">${esc(l)}</button>`).join('');
      $$('#cat-chips [data-cat]').forEach((b) => b.onclick = () => { catFilter = b.dataset.cat; renderCatChips(); renderProducts(); });
    };
    const renderProducts = () => {
      const q = prodSearch.trim().toLowerCase();
      const inOrder = new Set(draft.lines.map((l) => l.product_id));
      const list = S.products.filter((p) => (p.actif || inOrder.has(p.id))
        && (catFilter === 'toutes' || (p.categorie || 'Autre') === catFilter)
        && (!q || (p.nom + ' ' + (p.format || '') + ' ' + (p.categorie || '')).toLowerCase().includes(q)))
        .sort((a, b) => (inOrder.has(b.id) - inOrder.has(a.id)) || a.nom.localeCompare(b.nom));
      $('#catalog-pick').innerHTML = list.length ? list.map((p) => {
        const l = lineFor(p.id); const qn = l ? l.quantite : 0;
        const base = l || lineFromProduct(p, draft.type);
        const price = draft.type === 'pro' ? `${eur(base.unit_ht)} HT` : eur(base.unit_ttc);
        const late = draft.date_retrait && diffDays(draft.date_retrait, today()) < Number(p.delai_jours || 0);
        // Reste de parts de la recette pour la date choisie (commande en cours comprise)
        const pr = draft.date_retrait && partsCounted(p) ? productionFor(recetteOf(p), draft.date_retrait) : null;
        const dp = pr ? draftParts().find((x) => recetteKey(x.recette) === recetteKey(recetteOf(p))) : null;
        const reste = pr ? pr.parts - (dp ? dp.after : partsUsed(pr, draft.id).total) : null;
        return `<div class="pick-row ${qn ? 'has-qty' : ''}">
          <div><div class="pick-name">${esc(p.nom)}</div><div class="pick-meta">${esc([p.format, p.categorie].filter(Boolean).join(', '))}${p.delai_jours ? `, à commander ${p.delai_jours} j avant` : ''}${late ? ' <strong style="color:var(--alerte)">(délai court)</strong>' : ''}${pr ? `<br><span class="${reste < 0 ? 'alert-text' : ''}">${reste < 0 ? `${-reste} parts de trop` : `Reste ${reste} part${reste > 1 ? 's' : ''} de ${esc(recetteOf(p))}`}</span>` : ''}</div></div>
          <div class="pick-price">${price}</div>
          <div class="stepper">
            <button type="button" data-minus="${p.id}" aria-label="Retirer un ${esc(p.nom)}">−</button>
            <output aria-label="Quantité">${qn}</output>
            <button type="button" data-plus="${p.id}" aria-label="Ajouter un ${esc(p.nom)}">+</button>
          </div></div>`;
      }).join('') : '<p class="muted small">Aucun gâteau ne correspond. Ajoute-le au catalogue ou crée un gâteau sur mesure.</p>';
      $$('#catalog-pick [data-plus]').forEach((b) => b.onclick = () => { const l = lineFor(b.dataset.plus); setQty(b.dataset.plus, (l ? l.quantite : 0) + 1); });
      $$('#catalog-pick [data-minus]').forEach((b) => b.onclick = () => { const l = lineFor(b.dataset.minus); setQty(b.dataset.minus, (l ? l.quantite : 0) - 1); });
    };
    $('#prod-q').oninput = (e) => { prodSearch = e.target.value; renderProducts(); };

    // Gâteaux sur mesure (hors catalogue)
    const renderCustom = () => {
      const lines = draft.lines.filter((l) => l.custom);
      $('#custom-lines').innerHTML = lines.map((l) => `
        <div class="custom-line" data-key="${l.key}">
          <label class="field"><span>Gâteau sur mesure</span><input type="text" data-f="libelle" value="${esc(l.libelle)}" placeholder="Ex. Wedding cake 3 étages"></label>
          <label class="field"><span>Prix unitaire ${draft.type === 'pro' ? 'HT' : 'TTC'}</span><input type="number" min="0" step="0.01" inputmode="decimal" data-f="prix" value="${draft.type === 'pro' ? l.unit_ht : l.unit_ttc}"></label>
          <label class="field"><span>TVA</span><select data-f="tva">${TVAS.map((t) => `<option value="${t}" ${Number(l.tva) === t ? 'selected' : ''}>${pct(t)}</option>`).join('')}</select></label>
          <label class="field"><span>Quantité</span><input type="number" min="1" step="1" data-f="quantite" value="${l.quantite}" style="width:80px"></label>
          <button type="button" class="icon-btn" data-del="${l.key}" aria-label="Supprimer ce gâteau sur mesure">${icon('trash')}</button>
        </div>`).join('');
      $$('#custom-lines .custom-line').forEach((row) => {
        const l = draft.lines.find((x) => x.key === row.dataset.key);
        row.querySelectorAll('[data-f]').forEach((inp) => {
          const ev = inp.tagName === 'SELECT' ? 'onchange' : 'oninput';
          inp[ev] = () => {
            const f = inp.dataset.f;
            if (f === 'libelle') l.libelle = inp.value;
            if (f === 'quantite') l.quantite = Math.max(1, Math.round(num(inp.value, 1)));
            if (f === 'tva') { l.tva = num(inp.value, 0.055); if (draft.type === 'pro') l.unit_ttc = round2(l.unit_ht * (1 + l.tva)); else l.unit_ht = round2(l.unit_ttc / (1 + l.tva)); }
            if (f === 'prix') { const v = num(inp.value, 0); if (draft.type === 'pro') { l.unit_ht = v; l.unit_ttc = round2(v * (1 + l.tva)); } else { l.unit_ttc = v; l.unit_ht = round2(v / (1 + l.tva)); } }
            markDirty(); renderRecap();
          };
        });
        row.querySelector('[data-del]').onclick = () => { draft.lines = draft.lines.filter((x) => x !== l); markDirty(); renderCustom(); renderRecap(); };
      });
    };
    $('#add-custom').onclick = () => {
      draft.lines.push({ key: uid(), product_id: null, libelle: '', format: '', quantite: 1, custom: true, unit_ttc: 0, unit_ht: 0, tva: 0.055 });
      markDirty(); renderCustom(); renderRecap();
      const inputs = $$('#custom-lines [data-f="libelle"]'); if (inputs.length) inputs[inputs.length - 1].focus();
    };

    // --- Récapitulatif et alertes
    const computeWarnings = () => {
      const w = []; const d = draft.date_retrait;
      if (d) {
        if (d < today()) w.push('La date de retrait est passée.');
        const closure = closureFor(d);
        if (closure) w.push(`Boutique fermée ce jour-là (${closure.libelle || 'fermeture'}).`);
        else if (!hoursFor(d).ouvert) w.push(`Le ${JOURS[weekday(d)].toLowerCase()} est un jour de fermeture.`);
        const qty = draft.lines.reduce((s, l) => s + Number(l.quantite || 0), 0);
        const total = cakesOn(d, draft.id) + qty; const capa = capacityFor(d);
        if (capa && total > capa) w.push(`Capacité du jour dépassée : ${total} gâteaux pour ${capa} prévus.`);
        const max = Number(S.settings.max_commandes_creneau) || 0;
        if (draft.creneau && max && slotCount(d, draft.creneau, draft.id) >= max) w.push(`Le créneau de ${fmtTime(draft.creneau)} est déjà complet.`);
        draft.lines.forEach((l) => {
          const p = l.product_id && productById(l.product_id);
          if (p && p.delai_jours && diffDays(d, today()) < Number(p.delai_jours) && !isEdit) w.push(`${p.nom} se commande ${p.delai_jours} jours à l'avance.`);
        });
        draftParts().forEach((x) => {
          if (x.pr && x.after > x.pr.parts) w.push(`${x.recette} : ${x.after} parts commandées pour ${x.pr.parts} réalisées (${x.after - x.pr.parts} de trop). Reste avant cette commande : ${Math.max(0, x.pr.parts - x.before)} parts.`);
        });
      }
      draft.lines.filter((l) => l.custom && (!l.libelle.trim() || !(l.unit_ttc > 0))).forEach(() => w.push('Un gâteau sur mesure n’a pas de nom ou de prix.'));
      return w;
    };
    // Parts de la commande en cours, par recette, comparées aux parts réalisées
    function draftParts() {
      const d = draft.date_retrait; const g = new Map();
      draft.lines.forEach((l) => {
        const p = l.product_id && productById(l.product_id); const n = partsCounted(p);
        if (!p || !n) return;
        const k = recetteKey(recetteOf(p)); if (!g.has(k)) g.set(k, { recette: recetteOf(p), parts: 0 });
        g.get(k).parts += n * Number(l.quantite || 0);
      });
      return [...g.values()].map((x) => {
        const pr = d ? productionFor(x.recette, d) : null;
        const before = pr ? partsUsed(pr, draft.id).total : 0;
        return Object.assign(x, { pr, before, after: before + x.parts });
      });
    }
    const priced = () => draft.lines.map((l) => Object.assign({ product_id: l.product_id, libelle: l.libelle.trim() || 'Gâteau sur mesure', format: l.format || '' }, priceLine(l, l.quantite, draft.type)));
    const renderRecap = () => {
      const lines = priced(); const t = sumLines(lines); const w = computeWarnings();
      const qty = lines.reduce((s, l) => s + l.quantite, 0);
      $('#recap').innerHTML = `
        <h2>Récapitulatif</h2>
        <div class="muted small">${draft.client_nom ? esc(draft.client_nom) : 'Client à renseigner'}${draft.date_retrait ? `<br>${esc(fmtDay(draft.date_retrait))}${draft.creneau ? ' à ' + esc(fmtTime(draft.creneau)) : ''}` : ''}</div>
        <ul class="recap-lines">${lines.length ? lines.map((l) => `<li><span>${l.quantite} × ${esc(l.libelle)}</span><span>${eur(draft.type === 'pro' ? l.total_ht : l.total_ttc)}</span></li>`).join('') : '<li class="muted">Aucun gâteau pour l’instant</li>'}</ul>
        <div class="totals">
          <div><span>Total HT</span><span>${eur(t.total_ht)}</span></div>
          <div><span>TVA</span><span>${eur(t.total_tva)}</span></div>
          <div class="grand"><span>Total TTC</span><span>${eur(t.total_ttc)}</span></div>
          ${draft.acompte && draft.acompte_montant > 0 ? `<div><span>Acompte versé</span><span>− ${eur(draft.acompte_montant)}</span></div>` : ''}
          <div class="reste"><span>${draft.paye ? 'Déjà payée' : 'Reste à payer au retrait'}</span><span>${eur(draft.paye ? 0 : Math.max(0, round2(t.total_ttc - (draft.acompte ? draft.acompte_montant : 0))))}</span></div>
          <div class="muted small"><span>${qty} gâteau${qty > 1 ? 'x' : ''}</span><span>${draft.envoyer_confirmation ? 'Confirmation par email' : ''}</span></div>
        </div>
        ${(() => { const dp = draftParts(); return dp.length ? `<ul class="recap-parts">${dp.map((x) => `<li class="${x.pr && x.after > x.pr.parts ? 'over' : ''}"><span>${esc(x.recette)}</span><span>${x.parts} part${x.parts > 1 ? 's' : ''}${x.pr ? ` · ${x.after}/${x.pr.parts}` : ''}</span></li>`).join('')}</ul>` : ''; })()}
        ${w.length ? `<ul class="warnings">${w.map((x) => `<li>${icon('alert')}<span>${esc(x)}</span></li>`).join('')}</ul>` : ''}
        <button type="button" class="btn btn-dark" data-save>${isEdit ? 'Enregistrer les modifications' : 'Enregistrer la commande'}</button>`;
      $('#mb-total').innerHTML = `<small>${qty} gâteau${qty > 1 ? 'x' : ''}</small>${eur(t.total_ttc)}`;
      $('#recap [data-save]').onclick = save;
    };
    $('#mb-save').onclick = () => save();
    form.onsubmit = (e) => { e.preventDefault(); }; // la touche Entrée n'enregistre pas par erreur

    const validate = () => {
      const errs = [];
      $('#f-nom').classList.toggle('invalid', !draft.client_nom.trim()); if (!draft.client_nom.trim()) errs.push('#client_nom');
      $('#f-date').classList.toggle('invalid', !draft.date_retrait); if (!draft.date_retrait) errs.push('#date_retrait');
      const emailOk = isEmail(draft.client_email);
      $('#f-email').classList.toggle('invalid', !emailOk); $('#err-email').hidden = emailOk; if (!emailOk) errs.push('#client_email');
      $('#err-lines').hidden = draft.lines.length > 0; if (!draft.lines.length) errs.push('#add-custom');
      let acErr = '';
      if (draft.acompte) {
        const total = sumLines(priced()).total_ttc;
        if (!(draft.acompte_montant > 0)) acErr = 'Indique le montant de l’acompte, ou décoche la case.';
        else if (draft.lines.length && draft.acompte_montant > total) acErr = `L’acompte dépasse le total de la commande (${eur(total)}).`;
      }
      $('#f-acompte-montant').classList.toggle('invalid', !!acErr); $('#err-acompte').hidden = !acErr; $('#err-acompte').textContent = acErr;
      if (acErr) errs.push('#acompte_montant');
      return errs;
    };
    let saving = false;
    async function save() {
      if (saving) return;
      showErrors = true;
      const errs = validate();
      if (errs.length) { const el = $(errs[0]); el.scrollIntoView({ block: 'center' }); el.focus(); toast('Il manque des informations'); return; }
      const w = computeWarnings();
      if (w.length && !(await confirmDialog('Enregistrer malgré les alertes ?', w.map(esc).join('<br>'), 'Enregistrer quand même'))) return;
      saving = true;
      try {
        // 1. Client : création ou mise à jour de la fiche
        let customerId = draft.customer_id;
        const custData = { nom: draft.client_nom.trim(), telephone: draft.client_tel.trim(), email: draft.client_email.trim(), type: draft.type, societe: draft.type === 'pro' ? draft.societe.trim() : '' };
        if (customerId) {
          const c = S.customers.find((x) => x.id === customerId);
          if (c && (c.telephone !== custData.telephone || c.email !== custData.email || c.type !== custData.type || (c.societe || '') !== custData.societe)) {
            const saved = await store.upsert('customers', Object.assign({ id: c.id }, custData));
            Object.assign(c, saved);
          }
        } else {
          const saved = await store.upsert('customers', custData);
          S.customers.push(saved); customerId = saved.id;
        }
        // 2. Commande + lignes
        const lines = priced();
        const totals = sumLines(lines);
        const order = Object.assign({
          customer_id: customerId, client_nom: custData.nom, client_tel: custData.telephone, client_email: custData.email,
          type: draft.type, canal: draft.canal, date_retrait: draft.date_retrait, creneau: draft.creneau || null,
          message_gateau: draft.message_gateau.trim(), allergies: draft.allergies.trim(), notes: draft.notes.trim(),
          paye: draft.paye, moyen_paiement: draft.paye ? (draft.moyen_paiement || MOYENS[0]) : null,
          paye_le: draft.paye ? (draft.paye_le || new Date().toISOString()) : null,
          lieu_retrait: 'boutique',
          acompte_montant: draft.acompte ? round2(draft.acompte_montant) : 0,
          acompte_moyen: draft.acompte ? draft.acompte_moyen : null,
          acompte_le: draft.acompte ? (draft.acompte_le || new Date().toISOString()) : null
        }, totals);
        if (draft.id) { order.id = draft.id; order.statut = orderById(draft.id).statut; }
        const res = await store.saveOrder(order, lines);
        const i = S.orders.findIndex((o) => o.id === res.order.id);
        if (i >= 0) S.orders[i] = res.order; else S.orders.push(res.order);
        S.items = S.items.filter((it) => it.order_id !== res.order.id).concat(res.items);
        draft.dirty = false; leaveGuard = null;
        toast(isEdit ? 'Modifications enregistrées' : `Commande ${res.order.numero} enregistrée`);
        go('#/commande/' + res.order.id);
        if (draft.envoyer_confirmation) {
          const savedOrder = orderById(res.order.id);
          setTimeout(() => sendConfirmation(savedOrder), 80);
        }
      } catch (e) {
        console.error(e); toast('Commande non enregistrée : ' + (e.message || 'erreur'));
      } finally { saving = false; }
    }

    renderType(); renderClientLink(); renderDayChips(); renderSlots(); renderCatChips(); renderProducts(); renderCustom(); renderRecap();
    if (!isEdit && !draft.client_nom) $('#client_nom').focus();
    void showErrors;
  }

  /* ------------------------------------------------------------------
     Écran : Détail d'une commande
     ------------------------------------------------------------------ */
  function viewOrderDetail(id) {
    const o = orderById(id);
    if (!o) { view.innerHTML = `<div class="empty"><p>Cette commande n'existe pas ou a été supprimée.</p><a class="btn" href="#/commandes">Voir les commandes</a></div>`; return; }
    const its = itemsOf(o.id);
    const cancelled = o.statut === 'annulee';
    const idx = FLOW.indexOf(o.statut);
    const rel = relDay(o.date_retrait);
    const lieu = lieuById(o.lieu_retrait);
    view.innerHTML = `
      <div class="print-only"><img src="${esc(LOGO_SRC)}" alt=""><strong>${esc(CFG.NOM_BOUTIQUE)}</strong>, bon de commande</div>
      <div class="page-head">
        <div>
          <h1>${esc(o.client_nom)}</h1>
          <p>${esc(o.numero || '')}, ${o.type === 'pro' ? 'client professionnel' : 'particulier'}, reçue par ${esc((CANAUX[o.canal] || o.canal || '').toLowerCase())}</p>
        </div>
        <div class="page-actions no-print">
          ${cancelled ? '' : `<a class="btn" href="#/commande/${o.id}/modifier">${icon('edit')}Modifier</a>`}
          <a class="btn" href="#/nouvelle?copie=${o.id}">${icon('copy')}Recommander</a>
          <button class="btn" id="print">${icon('print')}Imprimer le bon</button>
        </div>
      </div>
      ${cancelled
        ? `<div class="banner warn no-print">${icon('alert')}<div>Cette commande est annulée. <button class="btn btn-sm" id="restore" style="margin-left:8px">Rétablir la commande</button></div></div>`
        : `<div class="stepline" role="group" aria-label="Statut de la commande">${FLOW.map((s, i) => `<button type="button" data-set="${s}" class="${i < idx ? 'done' : ''} ${i === idx ? 'current' : ''}" aria-pressed="${i === idx}">${STATUTS[s].label}</button>`).join('')}</div>`}
      <div class="detail-grid">
        <div>
          <section class="block">
            <h2>Retrait</h2>
            <div class="big-line">${rel ? esc(rel) + ', ' : ''}${esc(fmtDay(o.date_retrait))}${o.creneau ? ' à ' + esc(fmtTime(o.creneau)) : ''}</div>
            <p class="lieu-line"><strong>${esc(lieu.nom)}</strong>${lieuAdresse(lieu) ? `<br><span class="muted">${esc(lieuAdresse(lieu))}</span>` : ''}</p>
            <a class="no-print small" href="#/jour?d=${o.date_retrait}">Voir la journée</a>
          </section>
          <section class="block">
            <h2>Client</h2>
            <dl class="facts">
              <dt>Nom</dt><dd>${esc(o.client_nom)}</dd>
              ${o.client_tel ? `<dt>Téléphone</dt><dd><a href="tel:${esc(o.client_tel.replace(/\s/g, ''))}">${esc(o.client_tel)}</a></dd>` : ''}
              ${o.client_email ? `<dt>Email</dt><dd><a href="mailto:${esc(o.client_email)}">${esc(o.client_email)}</a></dd>` : ''}
            </dl>
          </section>
          <section class="block">
            <h2>Gâteaux</h2>
            <table class="items-table">
              <thead><tr><th>Gâteau</th><th>Qté</th><th>Prix unit. TTC</th><th>TVA</th><th>Total TTC</th></tr></thead>
              <tbody>${its.map((i) => `<tr><td><strong>${esc(i.libelle)}</strong>${i.format ? ` <span class="muted">(${esc(i.format)})</span>` : ''}</td><td>${i.quantite}</td><td>${eur(i.prix_unitaire_ttc)}</td><td>${pct(i.tva)}</td><td>${eur(i.total_ttc)}</td></tr>`).join('')}</tbody>
              <tfoot>
                <tr><td colspan="4">Total HT</td><td>${eur(o.total_ht)}</td></tr>
                <tr><td colspan="4">TVA</td><td>${eur(o.total_tva)}</td></tr>
                <tr class="grand"><td colspan="4">Total TTC</td><td>${eur(o.total_ttc)}</td></tr>
              </tfoot>
            </table>
          </section>
          ${(o.message_gateau || o.allergies || o.notes) ? `<section class="block" style="display:grid;gap:10px">
            <h2>Détails</h2>
            ${o.message_gateau ? `<div class="note-box"><strong>Sur le gâteau :</strong> « ${esc(o.message_gateau)} »</div>` : ''}
            ${o.allergies ? `<div class="note-box allergy">Allergies : ${esc(o.allergies)}</div>` : ''}
            ${o.notes ? `<div class="note-box" style="background:#F7F5F4"><strong>Note interne :</strong> ${esc(o.notes)}</div>` : ''}
          </section>` : ''}
          <section class="block no-print">
            <h2>Emails au client</h2>
            ${!o.client_email ? `<p class="small muted" style="margin:0">Pas d’email pour ce client. <a href="#/commande/${o.id}/modifier">Ajoute-le</a> pour lui envoyer la confirmation.</p>` : `
            <dl class="facts">
              <dt>Confirmation</dt><dd>${o.confirmation_envoyee_le ? 'Envoyée le ' + esc(fmtDateTime(o.confirmation_envoyee_le)) : 'Pas encore envoyée'}</dd>
              <dt>Rappel</dt><dd>${o.rappel_envoye_le ? 'Envoyé le ' + esc(fmtDateTime(o.rappel_envoye_le)) : (S.settings.rappel_actif ? `Prévu ${S.settings.rappel_jours} jours avant le retrait` : 'Rappels automatiques désactivés (Réglages)')}</dd>
            </dl>
            ${cancelled ? '' : `<div class="page-actions" style="margin-top:12px">
              <button class="btn btn-sm ${o.confirmation_envoyee_le ? '' : 'btn-primary'}" id="send-conf">${o.confirmation_envoyee_le ? 'Renvoyer la confirmation' : 'Envoyer la confirmation'}</button>
              <button class="btn btn-sm btn-ghost" id="preview-conf">Aperçu</button>
              <button class="btn btn-sm btn-ghost" id="preview-rappel">Aperçu du rappel</button>
            </div>`}`}
          </section>
          <section class="block no-print">
            <h2>Historique</h2>
            <p class="small muted" style="margin:0">Créée le ${esc(fmtDateTime(o.created_at))}${o.updated_at ? `, modifiée le ${esc(fmtDateTime(o.updated_at))}` : ''}.</p>
            ${cancelled ? '' : `<button class="btn btn-danger btn-sm" id="cancel" style="margin-top:14px">Annuler la commande</button>`}
          </section>
        </div>
        <aside class="pay-box">
          ${o.paye
            ? `<span class="tag tag-paid" style="justify-self:start">Payée</span><span class="amount">${eur(o.total_ttc)}</span>
               <span class="small muted">${esc(o.moyen_paiement || '')}${o.paye_le ? ', le ' + esc(fmtDateTime(o.paye_le)) : ''}</span>
               ${cancelled ? '' : '<button class="btn btn-sm btn-ghost no-print" id="unpay">Annuler l’encaissement</button>'}`
            : `<span class="small muted">Reste à encaisser au retrait</span><span class="amount">${eur(cancelled ? 0 : resteOf(o))}</span>
               ${cancelled ? '' : `<button class="btn btn-primary" id="pay">Encaisser</button>`}`}
          ${acompteOf(o) > 0 ? `<dl class="pay-facts">
               <dt>Total TTC</dt><dd>${eur(o.total_ttc)}</dd>
               <dt>Acompte versé</dt><dd>− ${eur(acompteOf(o))}</dd>
               <dd class="small muted pay-facts-note">${esc(o.acompte_moyen || '')}${o.acompte_le ? ', le ' + esc(fmtDateTime(o.acompte_le).slice(0, 10)) : ''}</dd>
             </dl>` : ''}
          ${!cancelled && STATUTS[o.statut].next ? `<button class="btn btn-dark" id="next">${esc(STATUTS[o.statut].action)}</button>` : ''}
        </aside>
      </div>`;

    $('#print').onclick = () => window.print();
    const nextBtn = $('#next'); if (nextBtn) nextBtn.onclick = () => advance(o.id);
    const payBtn = $('#pay'); if (payBtn) payBtn.onclick = () => openPayment(o, false);
    const unpay = $('#unpay'); if (unpay) unpay.onclick = async () => {
      if (!(await confirmDialog('Annuler l’encaissement ?', 'La commande repassera « À encaisser ».', 'Annuler l’encaissement', true))) return;
      const saved = await guard(() => store.updateOrder(o.id, { paye: false, moyen_paiement: null, paye_le: null }));
      if (saved) { Object.assign(o, saved); toast('Encaissement annulé'); router(); }
    };
    $$('[data-set]').forEach((b) => b.onclick = () => {
      const s = b.dataset.set; if (s === o.statut) return;
      if (s === 'retiree' && !o.paye) { openPayment(o, true); return; }
      setStatus(o, s);
    });
    const sendBtn = $('#send-conf'); if (sendBtn) sendBtn.onclick = async () => {
      sendBtn.disabled = true; sendBtn.textContent = 'Envoi…';
      const ok = await sendConfirmation(o);
      if (!ok && document.body.contains(sendBtn)) { sendBtn.disabled = false; sendBtn.textContent = o.confirmation_envoyee_le ? 'Renvoyer la confirmation' : 'Envoyer la confirmation'; }
    };
    const pvConf = $('#preview-conf'); if (pvConf) pvConf.onclick = () => previewEmail('confirmation', o);
    const pvRap = $('#preview-rappel'); if (pvRap) pvRap.onclick = () => previewEmail('rappel', o);
    const cancelBtn = $('#cancel'); if (cancelBtn) cancelBtn.onclick = async () => {
      const acompteMsg = acompteOf(o) > 0 ? `<br><br><strong>Un acompte de ${eur(acompteOf(o))} a été versé${o.acompte_moyen ? ' (' + esc(o.acompte_moyen.toLowerCase()) + ')' : ''}.</strong> Décide si tu le rembourses ou le conserves, et note-le dans les notes internes.` : '';
      if (!(await confirmDialog('Annuler cette commande ?', `La commande de ${esc(o.client_nom)} restera dans l’historique avec le statut « Annulée ». Les gâteaux ne compteront plus dans la capacité du jour.${acompteMsg}`, 'Annuler la commande', true))) return;
      setStatus(o, 'annulee');
    };
    const restore = $('#restore'); if (restore) restore.onclick = () => setStatus(o, 'recue');
  }

  /* ------------------------------------------------------------------
     Écran : Planning de la semaine + production
     ------------------------------------------------------------------ */
  function viewPlanning(start) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(start, i));
    const t = today();
    const cards = days.map((d) => {
      const open = isOpen(d); const cakes = cakesOn(d); const capa = capacityFor(d);
      const n = activeOrdersOn(d).length; const m = milestoneFor(d); const closure = closureFor(d);
      return `<a class="wday ${d === t ? 'today' : ''} ${open ? '' : 'closed'}" href="#/jour?d=${d}">
        <div><div class="wday-name">${esc(cap(parseDate(d).toLocaleDateString('fr-FR', { weekday: 'long' })))}</div>
        <div class="wday-num">${parseDate(d).getDate()}</div></div>
        <div>${open || n ? `<div class="wday-load"><strong>${n}</strong> commande${n > 1 ? 's' : ''}<br><strong>${cakes}</strong> / ${capa} gâteaux</div>${bar(cakes, capa)}` : `<div class="wday-load muted">${closure ? esc(closure.libelle || 'Fermé') : 'Fermé'}</div>`}
        ${m ? `<span class="tag">${esc(m.nom)}</span>` : ''}</div>
      </a>`;
    }).join('');

    // Parts par recette : productions de la semaine, puis recettes commandées sans production saisie
    const wFirst = days[0]; const wLast = days[6];
    const lots = S.productions.filter((x) => x.date_fin >= wFirst && x.date_debut <= wLast)
      .sort((a, b) => a.recette.localeCompare(b.recette) || a.date_debut.localeCompare(b.date_debut));
    const sansLot = new Map();
    partsLines((o) => o.date_retrait >= wFirst && o.date_retrait <= wLast).forEach((l) => {
      if (productionFor(l.recette, l.order.date_retrait)) return;
      const k = recetteKey(l.recette); if (!sansLot.has(k)) sansLot.set(k, { recette: l.recette, lines: [], first: l.order.date_retrait });
      const g = sansLot.get(k); g.lines.push(l); if (l.order.date_retrait < g.first) g.first = l.order.date_retrait;
    });
    const periode = (a, b) => a === b ? esc(fmtShort(a)) : `${esc(fmtShort(a))} → ${esc(fmtShort(b))}`;
    const partsRows = lots.map((x) => {
      const u = partsUsed(x); const reste = x.parts - u.total; const over = reste < 0;
      return `<tr class="${over ? 'over' : ''}">
        <td class="cell-strong">${esc(x.recette)}${x.notes ? `<div class="small muted">${esc(x.notes)}</div>` : ''}</td>
        <td>${periode(x.date_debut, x.date_fin)}</td>
        <td class="num"><strong>${u.total}</strong>/${x.parts}${bar(u.total, x.parts)}</td>
        <td class="small">${u.total ? esc(partsDetail(u.sizes)) : '<span class="muted">Aucune commande</span>'}</td>
        <td class="num ${over ? 'alert-text' : ''}"><strong>${over ? `${-reste} de trop` : reste}</strong>${!over && reste ? `<div class="small muted">${esc(possibleCakes(x.recette, reste))}</div>` : ''}</td>
        <td><button class="btn btn-sm" data-lot="${x.id}">Modifier</button></td></tr>`;
    }).concat([...sansLot.values()].sort((a, b) => a.recette.localeCompare(b.recette)).map((g) => {
      const u = partsSummary(g.lines);
      return `<tr class="no-lot">
        <td class="cell-strong">${esc(g.recette)}</td>
        <td class="muted small">Cette semaine</td>
        <td class="num"><strong>${u.total}</strong><span class="muted">/–</span></td>
        <td class="small">${esc(partsDetail(u.sizes))}</td>
        <td class="small muted">Parts réalisées non saisies</td>
        <td><button class="btn btn-sm" data-new-lot="${esc(g.recette)}" data-date="${g.first}">Saisir</button></td></tr>`;
    })).join('');

    // Tableau de production : gâteaux × jours
    const prod = new Map();
    days.forEach((d, di) => activeOrdersOn(d).forEach((o) => itemsOf(o.id).forEach((i) => {
      const k = i.libelle + (i.format ? ` (${i.format})` : '');
      if (!prod.has(k)) prod.set(k, Array(7).fill(0));
      prod.get(k)[di] += Number(i.quantite);
    })));
    const rows = [...prod.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    const colTotals = days.map((_, di) => rows.reduce((s, [, arr]) => s + arr[di], 0));
    const wEnd = days[6];
    const sameMonth = parseDate(start).getMonth() === parseDate(wEnd).getMonth();
    const title = sameMonth
      ? `Du ${parseDate(start).getDate()} au ${fmtDay(wEnd, { day: 'numeric', month: 'long', year: 'numeric' })}`
      : `Du ${fmtDay(start, { day: 'numeric', month: 'long' })} au ${fmtDay(wEnd, { day: 'numeric', month: 'long', year: 'numeric' })}`;

    view.innerHTML = `
      <div class="page-head">
        <div><h1>Planning</h1><p>${esc(title)}</p></div>
        <div class="page-actions day-nav">
          <a class="icon-btn" href="#/planning?s=${addDays(start, -7)}" aria-label="Semaine précédente">${icon('left')}</a>
          <a class="btn btn-sm ${start === mondayOf(t) ? 'btn-primary' : ''}" href="#/planning?s=${mondayOf(t)}">Cette semaine</a>
          <a class="icon-btn" href="#/planning?s=${addDays(start, 7)}" aria-label="Semaine suivante">${icon('right')}</a>
          <label class="sr" for="week-pick">Aller à la semaine du</label>
          <input type="date" id="week-pick" value="${start}" style="width:auto;min-height:40px">
        </div>
      </div>
      <div class="week">${cards}</div>
      <div class="section-head">
        <h2 class="section-title">Parts par recette</h2>
        <button class="btn btn-sm" id="add-lot">${icon('plus')}Saisir des parts réalisées</button>
      </div>
      ${partsRows ? `<div class="table-wrap"><table class="list parts-table">
        <thead><tr><th>Recette</th><th>Période</th><th class="num">Commandées / réalisées</th><th>Détail</th><th class="num">Reste</th><th><span class="sr">Action</span></th></tr></thead>
        <tbody>${partsRows}</tbody></table></div>`
      : `<div class="empty"><p>Aucune part réalisée ni commandée cette semaine.</p></div>`}
      <h2 class="section-title">Production de la semaine</h2>
      ${rows.length ? `<div class="table-wrap"><table class="list prod-table">
        <thead><tr><th>Gâteau</th>${days.map((d) => `<th>${esc(cap(parseDate(d).toLocaleDateString('fr-FR', { weekday: 'short' })))} ${parseDate(d).getDate()}</th>`).join('')}<th>Total</th></tr></thead>
        <tbody>${rows.map(([k, arr]) => `<tr><td class="cell-strong">${esc(k)}</td>${arr.map((q) => `<td class="num ${q ? 'cell-strong' : 'zero'}">${q || '–'}</td>`).join('')}<td class="num cell-strong">${arr.reduce((a, b) => a + b, 0)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><td>Total</td>${colTotals.map((q) => `<td class="num">${q}</td>`).join('')}<td class="num">${colTotals.reduce((a, b) => a + b, 0)}</td></tr></tfoot>
      </table></div>` : `<div class="empty"><p>Aucun gâteau à produire cette semaine.</p></div>`}`;
    $('#week-pick').onchange = (e) => { if (e.target.value) go('#/planning?s=' + mondayOf(e.target.value)); };
    $('#add-lot').onclick = () => editProduction(null, { date: start < today() && today() <= wLast ? today() : start });
    $$('[data-lot]').forEach((b) => b.onclick = () => editProduction(b.dataset.lot));
    $$('[data-new-lot]').forEach((b) => b.onclick = () => editProduction(null, { recette: b.dataset.newLot, date: b.dataset.date }));
  }

  // Saisie des parts réalisées pour une recette, sur un jour ou une période
  function editProduction(id, preset) {
    const x = id ? S.productions.find((y) => y.id === id) : { recette: (preset && preset.recette) || '', date_debut: (preset && preset.date) || today(), date_fin: (preset && preset.date) || today(), parts: '', notes: '' };
    if (!x) return;
    const recettes = recettesParts();
    openModal(id ? 'Modifier les parts réalisées' : 'Saisir des parts réalisées', `
      <label class="field" id="l-rec-f"><span>Recette <span class="req">*</span></span>
        <select id="l-rec">${recettes.includes(x.recette) || !x.recette ? '' : `<option selected>${esc(x.recette)}</option>`}<option value="">Choisir…</option>${recettes.map((r) => `<option ${recetteKey(r) === recetteKey(x.recette) ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label>
      <div class="grid-2">
        <label class="field"><span>Pour le retrait du</span><input type="date" id="l-deb" value="${esc(x.date_debut)}"></label>
        <label class="field"><span>Au <span class="hint">même jour si une seule date</span></span><input type="date" id="l-fin" value="${esc(x.date_fin)}"></label>
      </div>
      <label class="field" id="l-parts-f"><span>Parts réalisées <span class="req">*</span></span><input type="number" min="1" step="1" inputmode="numeric" id="l-parts" value="${esc(x.parts)}"></label>
      <p class="small muted" id="l-info" style="margin:-4px 0 0"></p>
      <label class="field"><span>Notes <span class="hint">facultatif</span></span><input type="text" id="l-notes" value="${esc(x.notes || '')}"></label>
      <p class="error-text" id="l-err" hidden></p>`,
      `${id ? `<button class="btn btn-danger" data-x="del" style="margin-right:auto">Supprimer</button>` : ''}
       <button class="btn" data-x="cancel">Retour</button><button class="btn btn-dark" data-x="ok">Enregistrer</button>`,
      (box) => {
        const info = () => {
          const r = $('#l-rec', box).value; const a = $('#l-deb', box).value; const b = $('#l-fin', box).value || a;
          if (!r || !a) { $('#l-info', box).textContent = ''; return; }
          const u = partsUsed({ recette: r, date_debut: a, date_fin: b < a ? a : b }, null);
          const sizes = sizesOfRecette(r);
          $('#l-info', box).textContent = `${u.total} part${u.total > 1 ? 's' : ''} déjà commandée${u.total > 1 ? 's' : ''} sur cette période${u.total ? ' (' + partsDetail(u.sizes) + ')' : ''}.${sizes.length ? ' Tailles : ' + sizes.map((n) => n + ' parts').join(', ') + '.' : ' Aucun gâteau de plusieurs parts au catalogue pour cette recette.'}`;
        };
        ['#l-rec', '#l-deb', '#l-fin'].forEach((sel) => { $(sel, box).onchange = info; });
        $('#l-deb', box).addEventListener('change', () => { const a = $('#l-deb', box).value; if (a && (!$('#l-fin', box).value || $('#l-fin', box).value < a)) $('#l-fin', box).value = a; info(); });
        info();
        box.querySelector('[data-x="cancel"]').onclick = closeModal;
        const del = box.querySelector('[data-x="del"]');
        if (del) del.onclick = async () => {
          closeModal();
          if (!(await confirmDialog('Supprimer ces parts réalisées ?', `${esc(x.recette)}, ${x.parts} parts. Les commandes ne changent pas.`, 'Supprimer', true))) return;
          await guard(async () => { await store.remove('productions', id); S.productions = S.productions.filter((y) => y.id !== id); toast('Parts réalisées supprimées'); router(); });
        };
        box.querySelector('[data-x="ok"]').onclick = async () => {
          const err = (m, sel) => { $('#l-err', box).textContent = m; $('#l-err', box).hidden = false; if (sel) $(sel, box).focus(); };
          const recette = $('#l-rec', box).value.trim(); const deb = $('#l-deb', box).value; const fin = $('#l-fin', box).value || deb;
          const parts = Math.round(num($('#l-parts', box).value, 0));
          if (!recette) return err('Choisis la recette.', '#l-rec');
          if (!deb) return err('Indique la date de retrait.', '#l-deb');
          if (fin < deb) return err('La date de fin est avant la date de début.', '#l-fin');
          if (!(parts > 0)) return err('Indique le nombre de parts réalisées.', '#l-parts');
          const clash = S.productions.find((y) => y.id !== id && recetteKey(y.recette) === recetteKey(recette) && y.date_debut <= fin && y.date_fin >= deb);
          if (clash) return err(`Des parts de ${clash.recette} sont déjà saisies pour ${clash.date_debut === clash.date_fin ? 'le ' + fmtShort(clash.date_debut) : 'la période du ' + fmtShort(clash.date_debut) + ' au ' + fmtShort(clash.date_fin)}. Modifie plutôt celles-ci.`);
          const row = { recette, date_debut: deb, date_fin: fin, parts, notes: $('#l-notes', box).value.trim() };
          if (id) row.id = id;
          const saved = await guard(() => store.upsert('productions', row), 'Parts non enregistrées');
          if (!saved) return;
          saved.parts = Number(saved.parts) || 0;
          const i = S.productions.findIndex((y) => y.id === saved.id);
          if (i >= 0) S.productions[i] = saved; else S.productions.push(saved);
          closeModal(); toast(id ? 'Parts réalisées modifiées' : 'Parts réalisées enregistrées'); router();
        };
      });
  }

  /* ------------------------------------------------------------------
     Écran : Catalogue
     ------------------------------------------------------------------ */
  let showHidden = false;
  function viewCatalogue() {
    const groups = new Map();
    S.products.filter((p) => showHidden || p.actif).sort((a, b) => a.nom.localeCompare(b.nom)).forEach((p) => {
      const k = p.categorie || 'Autre'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p);
    });
    const order = [...CATEGORIES, ...[...groups.keys()].filter((k) => !CATEGORIES.includes(k))];
    const hiddenCount = S.products.filter((p) => !p.actif).length;
    view.innerHTML = `
      <div class="page-head">
        <div><h1>Catalogue</h1><p>${S.products.filter((p) => p.actif).length} gâteaux proposés${hiddenCount ? `, ${hiddenCount} masqué${hiddenCount > 1 ? 's' : ''}` : ''}</p></div>
        <div class="page-actions">
          ${hiddenCount ? `<button class="btn" id="toggle-hidden">${showHidden ? 'Cacher les gâteaux masqués' : 'Afficher les gâteaux masqués'}</button>` : ''}
          <button class="btn" id="tailles-btn">Tailles par type</button>
          <button class="btn" id="import-prod">${icon('upload')}Importer (Excel)</button>
          <button class="btn btn-primary" id="add-prod">${icon('plus')}Ajouter un gâteau</button>
        </div>
      </div>
      ${groups.size ? order.filter((k) => groups.has(k)).map((k) => `
        <section class="cat-group"><h2>${esc(k)}</h2>
          ${groups.get(k).map((p) => `
            <div class="prod-row ${p.actif ? '' : 'inactive'}">
              <div><strong>${esc(p.nom)}</strong>${p.format ? ` <span class="muted">(${esc(p.format)})</span>` : ''}
                <div class="small muted">${esc([partsOfProduct(p) ? (partsOfProduct(p) === 1 ? 'Individuel, compté à l’unité' : partsOfProduct(p) + ' parts') + (recetteKey(recetteOf(p)) !== recetteKey(p.nom) ? ', recette « ' + recetteOf(p) + ' »' : '') : '', p.saison && p.saison !== "Toute l'année" ? p.saison : '', p.allergenes ? 'Allergènes : ' + p.allergenes : ''].filter(Boolean).join('. '))}</div>
                ${!partsOfProduct(p) && p.actif ? '<div class="small alert-text">Taille à renseigner</div>'
                  : (p.actif && taillesDefinies(p.categorie || 'Autre') && !taillesOf(p.categorie || 'Autre').includes(partsOfProduct(p)) ? `<div class="small alert-text">Taille non prévue pour le type ${esc(p.categorie || 'Autre')}</div>` : '')}</div>
              <span class="small muted prod-delay">${p.delai_jours ? `${p.delai_jours} j avant` : ''}</span>
              <div class="prod-prices">${p.prix_ttc != null ? eur(p.prix_ttc) + ' TTC' : '–'}<small>${p.prix_ht_pro != null && p.prix_ht_pro !== '' ? `Pro : ${eur(p.prix_ht_pro)} HT` : `TVA ${pct(p.tva)}`}</small></div>
              <button class="btn btn-sm" data-edit="${p.id}">Modifier</button>
            </div>`).join('')}
        </section>`).join('') : `<div class="empty"><p>Le catalogue est vide. Ajoute ton premier gâteau.</p></div>`}`;
    $('#add-prod').onclick = () => editProduct(null);
    $('#import-prod').onclick = () => openImport();
    $('#tailles-btn').onclick = () => editTailles();
    const th = $('#toggle-hidden'); if (th) th.onclick = () => { showHidden = !showHidden; viewCatalogue(); };
    $$('[data-edit]').forEach((b) => b.onclick = () => editProduct(b.dataset.edit));
  }
  /* ------------------------------------------------------------------
     Import du catalogue depuis Excel (.xlsx) ou CSV
     Lit les onglets « Gâteaux BtoC » et « Gâteaux BtoB » de la fiche de
     cadrage (ou tout tableau aux en-têtes équivalents), rapproche chaque
     ligne du catalogue existant, puis montre un aperçu avant d'enregistrer.
     ------------------------------------------------------------------ */
  const normTxt = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const IMPORT_FIELDS = {
    nom: ['nom du gateau', 'nom du produit', 'nom', 'gateau', 'produit', 'article'],
    format: ['format nb de parts', 'format conditionnement', 'format', 'nb de parts', 'conditionnement'],
    prix_ttc: ['prix ttc', 'prix particulier ttc', 'prix particulier'],
    prix_ht_pro: ['prix ht pro', 'prix pro ht', 'prix pro', 'prix ht professionnel'],
    tva: ['taux tva', 'taux de tva', 'tva'],
    categorie: ['categorie'],
    saison: ['jalon saison', 'saison', 'jalon'],
    delai_jours: ['delai mini de commande jours', 'delai minimum de commande', 'delai mini', 'delai minimum', 'delai'],
    allergenes: ['allergenes'],
    description: ['description courte site', 'description'],
    statut: ['statut']
  };
  const FIELD_LABELS = { format: 'format', categorie: 'catégorie', saison: 'saison', prix_ttc: 'prix TTC', prix_ht_pro: 'prix pro HT', tva: 'TVA', delai_jours: 'délai', allergenes: 'allergènes', description: 'description' };

  function matchHeader(h) {
    const n = normTxt(h);
    if (!n || n.includes('auto')) return null; // colonnes calculées (« Prix HT (auto) ») ignorées
    for (const [field, aliases] of Object.entries(IMPORT_FIELDS)) if (aliases.includes(n)) return field;
    for (const [field, aliases] of Object.entries(IMPORT_FIELDS)) if (aliases.some((a) => n.startsWith(a + ' '))) return field;
    return null;
  }
  function parseNumber(v) {
    if (v == null || v === '') return null;
    if (typeof v === 'number') return Number.isFinite(v) ? v : null;
    const s = String(v).replace(/[\s  €]/g, '').replace('%', '');
    const n = Number(s.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'));
    return Number.isFinite(n) ? n : null;
  }
  function parseTva(v) {
    if (v == null || v === '') return null;
    let n = parseNumber(v);
    if (n == null) return null;
    if (String(v).includes('%') || n > 1) n = n / 100;
    return Math.round(n * 10000) / 10000;
  }
  function cellText(v) {
    if (v == null) return '';
    if (v instanceof Date) return toDateStr(v);
    if (typeof v === 'object') {
      if (v.richText) return v.richText.map((r) => r.text).join('');
      if ('result' in v) return cellText(v.result);
      if ('text' in v) return String(v.text);
      if ('error' in v) return '';
      return '';
    }
    return String(v).trim();
  }
  function cellRaw(v) {
    if (v && typeof v === 'object' && !(v instanceof Date)) {
      if ('result' in v) return v.result;
      if (v.richText || 'text' in v) return cellText(v);
      return null;
    }
    return v;
  }
  function parseCsv(text) {
    const first = text.split(/\r?\n/, 1)[0] || '';
    const counts = { ';': (first.match(/;/g) || []).length, ',': (first.match(/,/g) || []).length, '\t': (first.match(/\t/g) || []).length };
    const sep = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = []; let cell = ''; let q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === sep) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  async function readTabularFile(file) {
    const name = file.name.toLowerCase();
    if (name.endsWith('.csv') || name.endsWith('.txt')) {
      const text = (await file.text()).replace(/^﻿/, '');
      return [{ name: file.name, rows: parseCsv(text) }];
    }
    if (name.endsWith('.xls')) throw new Error('le format .xls n’est pas pris en charge : enregistre le fichier en .xlsx');
    if (!name.endsWith('.xlsx')) throw new Error('choisis un fichier .xlsx ou .csv');
    await loadScript(LIBS.exceljs);
    const wb = new window.ExcelJS.Workbook();
    await wb.xlsx.load(await file.arrayBuffer());
    const sheets = [];
    wb.eachSheet((ws) => {
      const rows = [];
      const cols = ws.columnCount;
      ws.eachRow({ includeEmpty: true }, (r, n) => {
        const arr = [];
        for (let c = 1; c <= cols; c++) arr.push(cellRaw(r.getCell(c).value));
        rows[n - 1] = arr;
      });
      sheets.push({ name: ws.name, rows: Array.from(rows, (r) => r || []) });
    });
    return sheets;
  }

  // Transforme les feuilles en fiches gâteaux, fusionne BtoC et BtoB, rapproche du catalogue
  function buildImportPlan(sheets) {
    const records = []; const ignoredSheets = []; let skippedExamples = 0;
    const keyOf = (nom, format) => normTxt(nom) + '|' + normTxt(format);
    sheets.forEach((sheet) => {
      let headerRow = -1; let map = null;
      for (let i = 0; i < Math.min(sheet.rows.length, 15); i++) {
        const m = {}; (sheet.rows[i] || []).forEach((h, c) => { const f = matchHeader(cellText(h)); if (f && m[f] == null) m[f] = c; });
        if (m.nom != null && (m.prix_ttc != null || m.prix_ht_pro != null)) { headerRow = i; map = m; break; }
      }
      if (headerRow < 0) { ignoredSheets.push(sheet.name); return; }
      for (let i = headerRow + 1; i < sheet.rows.length; i++) {
        const r = sheet.rows[i] || [];
        const get = (f) => (map[f] == null ? null : r[map[f]]);
        const nom = cellText(get('nom'));
        if (!nom) continue;
        if (normTxt(nom).startsWith('exemple')) { skippedExamples++; continue; }
        if (normTxt(cellText(get('statut'))) === 'non concerne') continue;
        const rec = { nom: nom.replace(/\s+/g, ' ').trim(), sheet: sheet.name, line: i + 1, warnings: [] };
        const fmt = cellText(get('format')); if (fmt) rec.format = fmt;
        const ttc = parseNumber(cellRaw(get('prix_ttc'))); if (ttc != null) rec.prix_ttc = round2(ttc);
        const pro = parseNumber(cellRaw(get('prix_ht_pro'))); if (pro != null) rec.prix_ht_pro = round2(pro);
        const tvaRaw = get('tva'); const tva = parseTva(cellRaw(tvaRaw));
        if (tva != null) { rec.tva = tva; if (!TVAS.includes(tva)) rec.warnings.push(`TVA inhabituelle (${pct(tva)})`); }
        ['categorie', 'saison', 'allergenes', 'description'].forEach((f) => { const t = cellText(get(f)); if (t) rec[f] = t; });
        const delai = parseNumber(cellRaw(get('delai_jours'))); if (delai != null) rec.delai_jours = Math.max(0, Math.round(delai));
        if (map.prix_ttc != null && cellText(get('prix_ttc')) && ttc == null) rec.warnings.push('prix TTC illisible');
        if (map.prix_ht_pro != null && cellText(get('prix_ht_pro')) && pro == null) rec.warnings.push('prix pro illisible');
        records.push(rec);
      }
    });

    // Fusion des lignes qui décrivent le même gâteau (ex. onglet BtoC + onglet BtoB)
    const merged = [];
    records.forEach((rec) => {
      let target = merged.find((m) => keyOf(m.nom, m.format) === keyOf(rec.nom, rec.format));
      if (!target && !rec.format) { const same = merged.filter((m) => normTxt(m.nom) === normTxt(rec.nom)); if (same.length === 1) target = same[0]; }
      if (!target) { merged.push(Object.assign({}, rec, { sources: [`${rec.sheet}, ligne ${rec.line}`] })); return; }
      Object.keys(rec).forEach((k) => { if (!['sheet', 'line', 'warnings'].includes(k) && rec[k] != null && rec[k] !== '' && (target[k] == null || target[k] === '')) target[k] = rec[k]; });
      target.warnings = target.warnings.concat(rec.warnings);
      target.sources.push(`${rec.sheet}, ligne ${rec.line}`);
    });

    // Rapprochement avec le catalogue existant
    const plan = merged.map((rec) => {
      let existing = S.products.find((p) => keyOf(p.nom, p.format) === keyOf(rec.nom, rec.format));
      if (!existing) {
        const same = S.products.filter((p) => normTxt(p.nom) === normTxt(rec.nom));
        if (same.length === 1 && (!rec.format || !same[0].format)) existing = same[0];
      }
      if (rec.tva == null) { rec.tva = existing ? existing.tva : 0.055; if (!existing) rec.warnings.push('TVA absente : 5,5 % par défaut, à faire valider'); }
      const item = { rec, existing, changes: [], action: '' };
      if (existing) {
        Object.keys(FIELD_LABELS).forEach((f) => {
          if (rec[f] == null || rec[f] === '') return;
          const a = existing[f]; const b = rec[f];
          const same = (typeof b === 'number') ? Number(a) === b : normTxt(a) === normTxt(b) && String(a || '').trim() === String(b).trim();
          if (!same) item.changes.push(f);
        });
        item.action = item.changes.length ? 'maj' : 'identique';
      } else {
        item.action = (rec.prix_ttc == null && rec.prix_ht_pro == null) ? 'erreur' : 'nouveau';
        if (item.action === 'erreur') item.error = 'aucun prix';
      }
      return item;
    });
    return { plan, ignoredSheets, skippedExamples };
  }

  function openImport() {
    openModal('Importer des gâteaux', `
      <p style="margin:0">Choisis un fichier Excel (.xlsx) ou CSV. Les onglets <strong>Gâteaux BtoC</strong> et <strong>Gâteaux BtoB</strong> de la fiche de cadrage sont reconnus, comme tout tableau avec au moins une colonne « Nom du gâteau » et une colonne de prix.</p>
      <ul class="small muted" style="margin:0;padding-left:18px">
        <li>Les lignes « Exemple : … » et celles marquées « Non concerné » sont ignorées.</li>
        <li>Un gâteau déjà au catalogue (même nom et même format) est mis à jour, jamais créé en double.</li>
        <li>Rien n'est enregistré avant ta confirmation.</li>
      </ul>
      <label class="field"><span>Fichier</span><input type="file" id="imp-file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"></label>
      <p class="small" id="imp-msg" role="status" style="margin:0"></p>
      <div id="imp-preview"></div>`,
      `<button class="btn" data-x="template" style="margin-right:auto">${icon('download')}Télécharger le modèle</button>
       <button class="btn" data-x="cancel">Retour</button>
       <button class="btn btn-dark" data-x="ok" disabled>Importer</button>`,
      (box) => {
        let current = null;
        const okBtn = box.querySelector('[data-x="ok"]');
        box.querySelector('[data-x="cancel"]').onclick = closeModal;
        box.querySelector('[data-x="template"]').onclick = () => guard(downloadImportTemplate, 'Modèle non créé');
        const refreshCount = () => {
          const n = current ? current.plan.filter((it) => it.selected).length : 0;
          okBtn.disabled = !n;
          okBtn.textContent = n ? `Importer ${n} gâteau${n > 1 ? 'x' : ''}` : 'Importer';
        };
        $('#imp-file', box).onchange = async (e) => {
          const file = e.target.files[0]; if (!file) return;
          const msg = $('#imp-msg', box); const prev = $('#imp-preview', box);
          msg.textContent = 'Lecture du fichier…'; prev.innerHTML = ''; current = null; refreshCount();
          try {
            const sheets = await readTabularFile(file);
            current = buildImportPlan(sheets);
            current.plan.forEach((it) => { it.selected = it.action === 'nouveau' || it.action === 'maj'; });
            const c = (a) => current.plan.filter((it) => it.action === a).length;
            msg.innerHTML = current.plan.length
              ? `<strong>${c('nouveau')}</strong> nouveau${c('nouveau') > 1 ? 'x' : ''}, <strong>${c('maj')}</strong> à mettre à jour, ${c('identique')} déjà à jour${c('erreur') ? `, <span style="color:var(--alerte)">${c('erreur')} en erreur</span>` : ''}${current.skippedExamples ? `, ${current.skippedExamples} exemple${current.skippedExamples > 1 ? 's' : ''} ignoré${current.skippedExamples > 1 ? 's' : ''}` : ''}.`
              : 'Aucun gâteau trouvé. Vérifie que le tableau a une colonne « Nom du gâteau » et une colonne de prix.';
            if (current.ignoredSheets.length) msg.innerHTML += `<br><span class="muted">Onglets sans gâteaux, ignorés : ${esc(current.ignoredSheets.join(', '))}.</span>`;
            renderImportPreview(prev, current.plan, refreshCount);
          } catch (err) {
            console.error(err); msg.textContent = 'Lecture impossible : ' + (err.message || err);
          }
          refreshCount();
        };
        okBtn.onclick = async () => {
          if (!current) return;
          const todo = current.plan.filter((it) => it.selected);
          okBtn.disabled = true; box.querySelector('[data-x="cancel"]').disabled = true;
          let added = 0; let updated = 0;
          try {
            for (const it of todo) {
              okBtn.textContent = `Enregistrement ${added + updated + 1} / ${todo.length}…`;
              let row;
              if (it.existing) {
                row = { id: it.existing.id };
                it.changes.forEach((f) => { row[f] = it.rec[f]; });
              } else {
                row = { nom: it.rec.nom, format: it.rec.format || '', categorie: it.rec.categorie || 'Autre', saison: it.rec.saison || "Toute l'année",
                  prix_ttc: it.rec.prix_ttc != null ? it.rec.prix_ttc : null, prix_ht_pro: it.rec.prix_ht_pro != null ? it.rec.prix_ht_pro : null,
                  tva: it.rec.tva, delai_jours: it.rec.delai_jours != null ? it.rec.delai_jours : 2,
                  allergenes: it.rec.allergenes || '', description: it.rec.description || '', actif: true,
                  nb_parts: partsFromFormat(it.rec.format), recette: it.rec.nom };
              }
              const saved = await store.upsert('products', row);
              const i = S.products.findIndex((x) => x.id === saved.id);
              if (i >= 0) S.products[i] = Object.assign({}, S.products[i], saved); else S.products.push(saved);
              if (it.existing) updated++; else added++;
            }
            closeModal();
            toast(`${added} gâteau${added > 1 ? 'x' : ''} ajouté${added > 1 ? 's' : ''}, ${updated} mis à jour`);
            router();
          } catch (err) {
            console.error(err);
            $('#imp-msg', box).innerHTML = `<span style="color:var(--alerte)">Import interrompu : ${esc(err.message || err)}. ${added + updated} gâteau${added + updated > 1 ? 'x' : ''} déjà enregistré${added + updated > 1 ? 's' : ''} : recharge le catalogue avant de relancer l'import.</span>`;
            box.querySelector('[data-x="cancel"]').disabled = false;
            okBtn.textContent = 'Import interrompu';
          }
        };
      }, { wide: true });
  }

  function renderImportPreview(container, plan, onChange) {
    if (!plan.length) { container.innerHTML = ''; return; }
    const ACTION = { nouveau: ['Nouveau', 'st-prete'], maj: ['Mise à jour', 'st-preparation'], identique: ['Déjà à jour', 'st-retiree'], erreur: ['Erreur', 'st-annulee'] };
    container.innerHTML = `<div class="table-wrap import-table"><table class="list">
      <thead><tr><th><span class="sr">Importer</span></th><th>Gâteau</th><th>Action</th><th class="right">Prix TTC</th><th class="right">Pro HT</th><th class="right">TVA</th></tr></thead>
      <tbody>${plan.map((it, i) => {
        const r = it.rec; const [label, cls] = ACTION[it.action];
        const show = (f, v) => (v == null || v === '') ? 'vide'
          : (f === 'prix_ttc' || f === 'prix_ht_pro') ? eur(v) : f === 'tva' ? pct(v) : f === 'delai_jours' ? `${v} j` : null;
        const detail = it.action === 'maj' ? 'Change : ' + it.changes.map((f) => {
          const before = show(f, it.existing[f]); const after = show(f, r[f]);
          return after != null && before != null ? `${FIELD_LABELS[f]} ${before} → ${after}` : FIELD_LABELS[f];
        }).join(', ')
          : it.action === 'erreur' ? it.error : '';
        const notes = [detail, ...r.warnings].filter(Boolean);
        return `<tr>
          <td><input type="checkbox" data-i="${i}" ${it.selected ? 'checked' : ''} ${it.action === 'identique' || it.action === 'erreur' ? 'disabled' : ''} aria-label="Importer ${esc(r.nom)}" style="width:20px;height:20px;accent-color:var(--rose-encre)"></td>
          <td><strong>${esc(r.nom)}</strong>${r.format ? ` <span class="muted">(${esc(r.format)})</span>` : ''}
            ${notes.length ? `<div class="small" style="color:${r.warnings.length || it.action === 'erreur' ? 'var(--alerte)' : 'var(--taupe)'}">${esc(notes.join('. '))}</div>` : ''}</td>
          <td><span class="pill ${cls}">${label}</span></td>
          <td class="right num">${r.prix_ttc != null ? eur(r.prix_ttc) : '–'}</td>
          <td class="right num">${r.prix_ht_pro != null ? eur(r.prix_ht_pro) : '–'}</td>
          <td class="right num">${r.tva != null ? pct(r.tva) : '–'}</td>
        </tr>`;
      }).join('')}</tbody></table></div>`;
    container.querySelectorAll('[data-i]').forEach((cb) => cb.onchange = () => { plan[Number(cb.dataset.i)].selected = cb.checked; onChange(); });
  }

  async function downloadImportTemplate() {
    await loadScript(LIBS.exceljs);
    const wb = new window.ExcelJS.Workbook();
    const head = (ws, cols) => {
      ws.columns = cols.map(([h, w]) => ({ header: h, width: w }));
      ws.getRow(1).font = { bold: true };
      ws.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFCDCDA' } };
      ws.views = [{ state: 'frozen', ySplit: 1 }];
    };
    const c = wb.addWorksheet('Gâteaux BtoC');
    head(c, [['Nom du gâteau', 32], ['Format / nb de parts', 18], ['Prix TTC (€)', 14], ['Taux TVA', 10], ['Catégorie', 20], ['Jalon / saison', 16], ['Délai mini de commande (jours)', 16], ['Allergènes', 34], ['Description courte (site)', 40], ['Statut', 14]]);
    c.addRow(['Exemple : Bûche praliné noisette', '6 parts', 32, 0.055, 'Bûche', 'Noël', 3, 'Gluten, œufs, lait, fruits à coque', 'Biscuit noisette, mousse praliné', 'Exemple']);
    c.getColumn(4).numFmt = '0.0%';
    const b = wb.addWorksheet('Gâteaux BtoB');
    head(b, [['Nom du gâteau', 32], ['Format / conditionnement', 22], ['Prix HT pro (€)', 14], ['Taux TVA', 10], ['Délai mini de commande (jours)', 16], ['Statut', 14]]);
    b.addRow(['Exemple : Plateau mignardises', '50 pièces', 55, 0.055, 4, 'Exemple']);
    b.getColumn(4).numFmt = '0.0%';
    const buf = await wb.xlsx.writeBuffer();
    download('modele-import-catalogue.xlsx', buf, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  }

  function editProduct(id) {
    const p = id ? productById(id) : { nom: '', format: '', categorie: CATEGORIES[0], saison: SAISONS[0], prix_ttc: '', prix_ht_pro: '', tva: 0.055, delai_jours: 2, allergenes: '', description: '', actif: true, nb_parts: '', recette: '' };
    const used = id && S.items.some((i) => i.product_id === id);
    openModal(id ? 'Modifier le gâteau' : 'Ajouter un gâteau', `
      <label class="field"><span>Nom <span class="req">*</span></span><input type="text" id="p-nom" value="${esc(p.nom)}"></label>
      <div class="grid-2">
        <label class="field"><span>Type de gâteau</span><select id="p-cat">${typesList().map((c) => `<option ${(p.categorie || CATEGORIES[0]) === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
        <label class="field"><span>Taille</span><select id="p-taille"></select><span class="hint" id="p-taille-hint"></span></label>
      </div>
      <div class="grid-2" id="p-autre" hidden>
        <label class="field"><span>Format affiché</span><input type="text" id="p-format" value="${esc(p.format || '')}" placeholder="Ex. 24 pièces"></label>
        <label class="field"><span>Nombre de parts <span class="hint">1 pour un individuel</span></span><input type="number" min="1" step="1" inputmode="numeric" id="p-parts" value="${p.nb_parts == null ? '' : esc(p.nb_parts)}"></label>
      </div>
      <label class="field"><span>Recette <span class="hint">les tailles d'une même recette partagent les parts réalisées</span></span><input type="text" id="p-recette" list="p-recettes" value="${esc(p.recette || '')}" placeholder="Le nom du gâteau, si vide">
        <datalist id="p-recettes">${recettesList().map((r) => `<option value="${esc(r)}">`).join('')}</datalist></label>
      <div class="grid-3">
        <label class="field"><span>Prix particulier TTC</span><input type="number" min="0" step="0.01" inputmode="decimal" id="p-ttc" value="${p.prix_ttc == null ? '' : p.prix_ttc}"></label>
        <label class="field"><span>Prix pro HT <span class="hint">facultatif</span></span><input type="number" min="0" step="0.01" inputmode="decimal" id="p-pro" value="${p.prix_ht_pro == null ? '' : p.prix_ht_pro}"></label>
        <label class="field"><span>TVA</span><select id="p-tva">${TVAS.map((t) => `<option value="${t}" ${Number(p.tva) === t ? 'selected' : ''}>${pct(t)}</option>`).join('')}</select></label>
      </div>
      <p class="small muted" style="margin:-4px 0 0" id="p-ht"></p>
      <div class="grid-2">
        <label class="field"><span>Délai minimum (jours)</span><input type="number" min="0" step="1" id="p-delai" value="${p.delai_jours == null ? 0 : p.delai_jours}"></label>
        <label class="field"><span>Saison</span><select id="p-saison">${SAISONS.map((s) => `<option ${p.saison === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>Allergènes</span><input type="text" id="p-all" value="${esc(p.allergenes || '')}" placeholder="Ex. gluten, œufs, lait, fruits à coque"></label>
      <label class="field"><span>Description</span><textarea id="p-desc">${esc(p.description || '')}</textarea></label>
      <label class="check"><input type="checkbox" id="p-actif" ${p.actif ? 'checked' : ''}>Proposé à la commande</label>`,
      `${id && !used ? `<button class="btn btn-danger" data-x="del" style="margin-right:auto">Supprimer</button>` : ''}
       <button class="btn" data-x="cancel">Retour</button><button class="btn btn-dark" data-x="ok">Enregistrer</button>`,
      (box) => {
        const upd = () => {
          const ttc = num($('#p-ttc', box).value, NaN); const tva = num($('#p-tva', box).value, 0.055);
          $('#p-ht', box).textContent = Number.isFinite(ttc) ? `Soit ${eur(round2(ttc / (1 + tva)))} HT pour un particulier.` : '';
        };
        $('#p-ttc', box).oninput = upd; $('#p-tva', box).onchange = upd; upd();
        // Taille : choisie parmi celles du type de gâteau (Catalogue > Tailles par type), ou « Autre format »
        const current = partsOfProduct(p);
        const fillTailles = (keepCurrent) => {
          const type = $('#p-cat', box).value; const list = taillesOf(type);
          const extra = keepCurrent && current && !list.includes(current) ? current : null;
          const sel = keepCurrent ? (current || '') : (list.length === 1 ? list[0] : '');
          $('#p-taille', box).innerHTML = `<option value="">Choisir…</option>`
            + list.map((n) => `<option value="${n}" ${String(sel) === String(n) ? 'selected' : ''}>${fmtTaille(n)}</option>`).join('')
            + (extra ? `<option value="${extra}" selected>${fmtTaille(extra)} (non prévue pour ce type)</option>` : '')
            + `<option value="autre" ${keepCurrent && !current && p.format ? 'selected' : ''}>Autre format…</option>`;
          if (!list.length && !extra) $('#p-taille', box).value = 'autre';
          $('#p-taille-hint', box).innerHTML = list.length ? '' : 'Aucune taille pour ce type : <button type="button" class="link-btn" id="p-go-tailles">les définir</button>';
          const go = $('#p-go-tailles', box); if (go) go.onclick = () => { closeModal(); editTailles(type); };
          onTaille();
        };
        const onTaille = () => {
          const v = $('#p-taille', box).value;
          $('#p-autre', box).hidden = v !== 'autre';
          if (v && v !== 'autre') {
            const n = Number(v);
            $('#p-parts', box).value = n;
            if (partsFromFormat($('#p-format', box).value) !== n) $('#p-format', box).value = fmtTaille(n);
          }
        };
        $('#p-taille', box).onchange = onTaille;
        $('#p-cat', box).onchange = () => fillTailles(false);
        fillTailles(true);
        box.querySelector('[data-x="cancel"]').onclick = closeModal;
        const del = box.querySelector('[data-x="del"]');
        if (del) del.onclick = async () => {
          closeModal();
          if (!(await confirmDialog('Supprimer ce gâteau ?', `${esc(p.nom)} sera retiré du catalogue.`, 'Supprimer', true))) return;
          await guard(async () => { await store.remove('products', id); S.products = S.products.filter((x) => x.id !== id); toast('Gâteau supprimé'); router(); });
        };
        box.querySelector('[data-x="ok"]').onclick = async () => {
          const nom = $('#p-nom', box).value.trim();
          if (!nom) { $('#p-nom', box).closest('.field').classList.add('invalid'); $('#p-nom', box).focus(); return; }
          const ttcRaw = $('#p-ttc', box).value; const proRaw = $('#p-pro', box).value;
          if (ttcRaw === '' && proRaw === '') { toast('Indique au moins un prix'); $('#p-ttc', box).focus(); return; }
          if (!$('#p-taille', box).value) { toast('Choisis la taille du gâteau'); $('#p-taille', box).focus(); return; }
          const row = {
            nom, format: $('#p-format', box).value.trim(), categorie: $('#p-cat', box).value, saison: $('#p-saison', box).value,
            prix_ttc: ttcRaw === '' ? null : round2(num(ttcRaw)), prix_ht_pro: proRaw === '' ? null : round2(num(proRaw)),
            tva: num($('#p-tva', box).value, 0.055), delai_jours: Math.max(0, Math.round(num($('#p-delai', box).value, 0))),
            allergenes: $('#p-all', box).value.trim(), description: $('#p-desc', box).value.trim(), actif: $('#p-actif', box).checked,
            nb_parts: $('#p-parts', box).value === '' ? null : Math.max(1, Math.round(num($('#p-parts', box).value, 1))),
            recette: $('#p-recette', box).value.trim().replace(/\s+/g, ' ') || nom
          };
          if (id) row.id = id;
          const saved = await guard(() => store.upsert('products', row), 'Gâteau non enregistré');
          if (!saved) return;
          const i = S.products.findIndex((x) => x.id === saved.id);
          if (i >= 0) S.products[i] = saved; else S.products.push(saved);
          closeModal(); toast(id ? 'Gâteau modifié' : 'Gâteau ajouté'); router();
        };
      });
  }

  // Tailles autorisées par type de gâteau (ex. Bûche : individuel, 4 et 8 parts)
  function editTailles(focusType) {
    const COMMON = [1, 2, 4, 6, 8, 10, 12, 16, 20];
    const types = typesList();
    const sel = {}; types.forEach((t) => { sel[t] = new Set(taillesOf(t)); });
    const used = (t) => S.products.filter((p) => (p.categorie || 'Autre') === t).length;
    const row = (t) => {
      const values = [...new Set([...COMMON, ...sel[t]])].sort((a, b) => a - b);
      return `<div class="taille-row" data-type="${esc(t)}">
        <div class="taille-type"><strong>${esc(t)}</strong><span class="small muted">${used(t) ? `${used(t)} gâteau${used(t) > 1 ? 'x' : ''}` : 'aucun gâteau'}</span></div>
        <div class="chips">${values.map((n) => `<button type="button" class="chip" data-n="${n}" aria-pressed="${sel[t].has(n)}">${fmtTaille(n)}</button>`).join('')}
          <span class="taille-autre"><label class="sr" for="ta-${esc(t)}">Autre taille pour ${esc(t)}</label><input type="number" min="1" max="500" step="1" inputmode="numeric" placeholder="Autre" id="ta-${esc(t)}"><button type="button" class="btn btn-sm" data-add>Ajouter</button></span>
        </div></div>`;
    };
    openModal('Tailles par type de gâteau', `
      <p class="small muted" style="margin:0">Choisis les tailles proposées pour chaque type. Sur la fiche d'un gâteau, la taille se choisit ensuite dans cette liste.</p>
      <div class="tailles-list" id="tailles-list">${types.map(row).join('')}</div>`,
      `<button class="btn" data-x="cancel">Retour</button><button class="btn btn-dark" data-x="ok">Enregistrer</button>`,
      (box) => {
        const bind = (el) => {
          const t = el.dataset.type;
          el.querySelectorAll('[data-n]').forEach((b) => b.onclick = () => {
            const n = Number(b.dataset.n);
            if (sel[t].has(n)) sel[t].delete(n); else sel[t].add(n);
            b.setAttribute('aria-pressed', String(sel[t].has(n)));
          });
          el.querySelector('[data-add]').onclick = () => {
            const inp = el.querySelector('input'); const n = Math.round(num(inp.value, 0));
            if (!(n > 0 && n <= 500)) { inp.focus(); toast('Indique un nombre de parts'); return; }
            sel[t].add(n); const fresh = document.createElement('div'); fresh.innerHTML = row(t);
            el.replaceWith(fresh.firstElementChild); bind(box.querySelector(`.taille-row[data-type="${CSS.escape(t)}"]`));
          };
        };
        box.querySelectorAll('.taille-row').forEach(bind);
        if (focusType) { const el = box.querySelector(`.taille-row[data-type="${CSS.escape(focusType)}"]`); if (el) { el.classList.add('focus'); el.scrollIntoView({ block: 'center' }); } }
        box.querySelector('[data-x="cancel"]').onclick = closeModal;
        box.querySelector('[data-x="ok"]').onclick = async () => {
          const next = JSON.parse(JSON.stringify(S.settings));
          next.tailles = {}; types.forEach((t) => { next.tailles[t] = [...sel[t]].sort((a, b) => a - b); });
          const saved = await guard(() => store.saveSettings(next), 'Tailles non enregistrées');
          if (!saved) return;
          S.settings = mergeSettings(next);
          const horsListe = S.products.filter((p) => p.actif && partsOfProduct(p) && !taillesOf(p.categorie || 'Autre').includes(partsOfProduct(p))).length;
          closeModal();
          toast(horsListe ? `Tailles enregistrées. ${horsListe} gâteau${horsListe > 1 ? 'x ont' : ' a'} une taille non prévue : voir le catalogue` : 'Tailles enregistrées');
          router();
        };
      }, { wide: true });
  }

  /* ------------------------------------------------------------------
     Écran : Réglages (horaires, capacité, fermetures, temps forts, données)
     ------------------------------------------------------------------ */
  function viewSettings() {
    const s = JSON.parse(JSON.stringify(S.settings));
    const dayOrder = [1, 2, 3, 4, 5, 6, 0];
    const ms = S.milestones.slice().sort((a, b) => String(a.debut_retrait || '').localeCompare(String(b.debut_retrait || '')));
    view.innerHTML = `
      <div class="page-head"><div><h1>Réglages</h1><p>Horaires, capacité et temps forts utilisés pour proposer les créneaux.</p></div></div>

      <section class="settings-section">
        <h2 class="section-title">Horaires de retrait</h2>
        <p>Les créneaux proposés dans une commande sont calculés à partir de ces horaires. Coche « Coupure » pour fermer le midi : aucun créneau ne sera proposé pendant ce temps.</p>
        <div class="hours">${dayOrder.map((i) => {
          const h = s.horaires[i];
          return `
          <div class="hour-row ${h.ouvert ? '' : 'off'} ${h.pause_debut ? 'has-pause' : ''}" data-day="${i}">
            <strong class="hr-day">${JOURS[i]}</strong>
            <label class="check hr-open"><input type="checkbox" data-h="ouvert" ${h.ouvert ? 'checked' : ''}>Ouvert</label>
            <label class="field hr-t"><span class="hr-lab">Ouverture</span><input type="time" data-h="debut" value="${esc(h.debut)}"></label>
            <label class="field hr-t"><span class="hr-lab">Fermeture</span><input type="time" data-h="fin" value="${esc(h.fin)}"></label>
            <label class="check hr-cut"><input type="checkbox" data-h="coupure" ${h.pause_debut ? 'checked' : ''}>Coupure</label>
            <label class="field hr-t hr-p"><span class="hr-lab">Fermé à</span><input type="time" data-h="pause_debut" value="${esc(h.pause_debut || '')}"></label>
            <label class="field hr-t hr-p"><span class="hr-lab">Réouverture</span><input type="time" data-h="pause_fin" value="${esc(h.pause_fin || '')}"></label>
          </div>`;
        }).join('')}</div>
        <button class="btn btn-sm" id="same-pause" style="margin-top:12px">Même coupure pour tous les jours ouverts</button>
      </section>

      <section class="settings-section">
        <h2 class="section-title">Créneaux et capacité</h2>
        <div class="grid-3">
          <label class="field"><span>Durée d'un créneau</span><select id="s-step">${[15, 30, 60].map((m) => `<option value="${m}" ${s.creneau_minutes === m ? 'selected' : ''}>${m} minutes</option>`).join('')}</select></label>
          <label class="field"><span>Commandes max par créneau</span><input type="number" min="1" id="s-maxslot" value="${s.max_commandes_creneau}"></label>
          <label class="field"><span>Gâteaux max par jour</span><input type="number" min="1" id="s-capa" value="${s.capacite_jour}"><span class="hint">Hors temps forts</span></label>
        </div>
      </section>

      <section class="settings-section">
        <h2 class="section-title">Fermetures exceptionnelles</h2>
        <p>Congés, jours fériés : ces dates s'affichent comme fermées.</p>
        <ul class="mini-list" id="closures">${(s.fermetures || []).length ? s.fermetures.slice().sort((a, b) => a.debut.localeCompare(b.debut)).map((f) => `
          <li><span><strong>${esc(f.libelle || 'Fermeture')}</strong><br><span class="small muted">${f.fin && f.fin !== f.debut ? `Du ${esc(fmtShort(f.debut))} au ${esc(fmtShort(f.fin))}` : `Le ${esc(fmtShort(f.debut))}`}</span></span>
          <button class="icon-btn" data-delclosure="${esc(f.id)}" aria-label="Supprimer cette fermeture">${icon('trash')}</button></li>`).join('') : '<li class="muted">Aucune fermeture prévue.</li>'}</ul>
        <div class="grid-3" style="align-items:end">
          <label class="field"><span>Du</span><input type="date" id="c-debut"></label>
          <label class="field"><span>Au <span class="hint">facultatif</span></span><input type="date" id="c-fin"></label>
          <label class="field"><span>Motif</span><input type="text" id="c-lib" placeholder="Ex. Congés d'été"></label>
        </div>
        <button class="btn" id="add-closure" style="margin-top:12px">${icon('plus')}Ajouter la fermeture</button>
      </section>

      <section class="settings-section">
        <h2 class="section-title">Boutique</h2>
        <p>Ces informations apparaissent dans les emails envoyés aux clients : vérifie-les avant d’activer l’envoi.</p>
        <div class="grid-2">
          <label class="field"><span>Nom de la boutique</span><input type="text" data-b="nom" value="${esc(s.boutique.nom)}"></label>
          <label class="field"><span>Adresse de la boutique</span><input type="text" data-b="adresse" value="${esc(s.boutique.adresse)}" placeholder="Numéro, rue, code postal, ville"></label>
          <label class="field"><span>Téléphone</span><input type="tel" data-b="telephone" value="${esc(s.boutique.telephone)}"></label>
          <label class="field"><span>Email de la boutique <span class="hint">les clients y répondent</span></span><input type="email" data-b="email" value="${esc(s.boutique.email)}"></label>
        </div>
        <label class="field" style="margin-top:14px"><span>Consignes de retrait <span class="hint">facultatif, reprises dans les emails</span></span><input type="text" id="s-infos" value="${esc(s.lieux[0].infos)}" placeholder="Ex. se garer sur le parking de l’église"></label>
      </section>

      <section class="settings-section">
        <h2 class="section-title">Acompte et emails</h2>
        <div class="grid-2">
          <label class="field"><span>Acompte proposé par défaut</span><span class="input-suffix"><input type="number" min="0" step="1" id="s-acompte" value="${esc(s.acompte_defaut)}"><span aria-hidden="true">€</span></span></label>
          <label class="field"><span>Moyens de paiement indiqués au client</span><input type="text" id="s-paiement" value="${esc(s.paiement_texte)}"></label>
          <label class="field"><span>Adresse d’envoi des emails <span class="hint">doit être validée dans Brevo</span></span><input type="email" id="s-from" value="${esc(s.email_expediteur)}" placeholder="contact@…"></label>
        </div>
        <h3 class="sub-title">« Bon à savoir », en bas des emails</h3>
        <p class="small muted" style="margin-top:-4px">Les allergènes de chaque gâteau sont repris automatiquement de sa fiche du catalogue.</p>
        <div class="grid-2">
          <label class="field"><span>Conservation</span><textarea id="s-conservation" rows="3" placeholder="Combien de temps, et dans quelles conditions">${esc(s.email_conservation)}</textarea></label>
          <label class="field"><span>Conditions d’annulation</span><textarea id="s-annulation" rows="3" placeholder="Délai pour annuler, et ce que devient l’acompte">${esc(s.email_annulation)}</textarea></label>
        </div>
        <label class="check" style="margin-top:12px"><input type="checkbox" id="s-copie" ${s.email_copie_boutique ? 'checked' : ''}>Recevoir une copie cachée de chaque email sur l’email de la boutique</label>
        <h3 class="sub-title">Rappel avant le retrait</h3>
        <div class="grid-3" style="align-items:end">
          <label class="field"><span>Envoyé</span><select id="s-rjours">${[1, 2, 3].map((n) => `<option value="${n}" ${s.rappel_jours === n ? 'selected' : ''}>${n} jour${n > 1 ? 's' : ''} avant</option>`).join('')}</select></label>
          <label class="field"><span>À partir de</span><select id="s-rheure">${Array.from({ length: 28 }, (_, i) => minToTime(420 + i * 30)).map((h) => `<option value="${h}" ${s.rappel_heure === h ? 'selected' : ''}>${fmtTime(h)}</option>`).join('')}</select></label>
          <label class="check"><input type="checkbox" id="s-ractif" ${s.rappel_actif ? 'checked' : ''}>Envoyer les rappels automatiquement</label>
        </div>
        <p class="small muted">Le rappel redonne la date, l’adresse de la boutique, le reste à payer et les moyens de paiement. Il ne part qu’une fois par commande, et pas pour une commande passée moins de ${s.rappel_jours} jour${s.rappel_jours > 1 ? 's' : ''} avant le retrait.</p>
        <div class="page-actions"><button class="btn btn-sm" id="pv-conf">Aperçu de la confirmation</button><button class="btn btn-sm" id="pv-rappel">Aperçu du rappel</button></div>
      </section>

      <div class="settings-section" style="border-top:0;padding-top:0"><button class="btn btn-dark" id="save-settings">Enregistrer les réglages</button></div>

      <section class="settings-section">
        <h2 class="section-title">Temps forts de l'année</h2>
        <p>Noël, galette, Pâques… Pendant les dates de retrait, la capacité du jour est remplacée par celle du temps fort.</p>
        <ul class="mini-list">${ms.length ? ms.map((m) => `
          <li><span><strong>${esc(m.nom)}</strong><br><span class="small muted">Commandes ${m.debut_commandes ? 'du ' + esc(fmtShort(m.debut_commandes)) : ''}${m.fin_commandes ? ' au ' + esc(fmtShort(m.fin_commandes)) : ''}. Retrait ${m.debut_retrait ? 'du ' + esc(fmtShort(m.debut_retrait)) : ''}${m.fin_retrait ? ' au ' + esc(fmtShort(m.fin_retrait)) : ''}${m.capacite_jour ? `. ${m.capacite_jour} gâteaux par jour` : ''}.</span></span>
          <button class="btn btn-sm" data-ms="${m.id}">Modifier</button></li>`).join('') : '<li class="muted">Aucun temps fort.</li>'}</ul>
        <button class="btn" id="add-ms">${icon('plus')}Ajouter un temps fort</button>
      </section>

      ${isOnline ? `
      <section class="settings-section">
        <h2 class="section-title">Mot de passe</h2>
        <p>Choisis un mot de passe d'au moins 10 caractères. Le navigateur de la tablette pourra le retenir.</p>
        <form id="pass-form" class="grid-2" style="align-items:end" novalidate>
          <input type="email" autocomplete="username" value="${esc(S.user && S.user.email)}" hidden>
          <label class="field"><span>Nouveau mot de passe</span><input type="password" id="new-pass" autocomplete="new-password" minlength="10"></label>
          <label class="field"><span>Confirmer</span><input type="password" id="new-pass2" autocomplete="new-password" minlength="10"></label>
          <div><button class="btn btn-dark" type="submit">Changer le mot de passe</button></div>
        </form>
      </section>` : ''}

      <section class="settings-section">
        <h2 class="section-title">Données</h2>
        <p class="small muted" style="margin-top:-6px">Version de l'appli : ${esc(APP_VERSION)}</p>
        <p>${isOnline ? `Données enregistrées en ligne. Connectée avec <strong>${esc(S.user && S.user.email)}</strong>.` : 'Mode démo : les données sont enregistrées uniquement dans ce navigateur. Elles disparaissent si l’historique du navigateur est vidé.'}</p>
        <div class="page-actions">
          <button class="btn" id="backup">${icon('download')}Télécharger une sauvegarde</button>
          ${isOnline ? `<button class="btn" id="logout">${icon('logout')}Se déconnecter</button>` : `
            <label class="btn" for="restore-file">Restaurer une sauvegarde</label><input type="file" id="restore-file" accept="application/json" hidden>
            <button class="btn btn-danger" id="reset-demo">Remettre les données d'exemple</button>`}
        </div>
      </section>`;

    const setPause = (row, i, pd, pf) => {
      s.horaires[i].pause_debut = pd; s.horaires[i].pause_fin = pf;
      row.querySelector('[data-h="pause_debut"]').value = pd;
      row.querySelector('[data-h="pause_fin"]').value = pf;
      row.querySelector('[data-h="coupure"]').checked = !!pd;
      row.classList.toggle('has-pause', !!pd);
    };
    $$('.hour-row').forEach((row) => {
      const i = Number(row.dataset.day);
      row.querySelectorAll('[data-h]').forEach((inp) => inp.onchange = () => {
        const k = inp.dataset.h;
        if (k === 'coupure') {
          if (inp.checked) setPause(row, i, s.horaires[i].pause_debut || '12:30', s.horaires[i].pause_fin || '14:00');
          else setPause(row, i, '', '');
          return;
        }
        s.horaires[i][k] = k === 'ouvert' ? inp.checked : inp.value;
        row.classList.toggle('off', !s.horaires[i].ouvert);
      });
    });
    $('#same-pause').onclick = () => {
      const ref = dayOrder.map((i) => s.horaires[i]).find((h) => h.ouvert && h.pause_debut && h.pause_fin);
      if (!ref) { toast('Coche d’abord « Coupure » sur un jour ouvert et règle ses heures'); return; }
      let n = 0;
      $$('.hour-row').forEach((row) => {
        const i = Number(row.dataset.day);
        if (!s.horaires[i].ouvert) return;
        // on n'ajoute pas de coupure à un jour qui ferme avant la reprise (ex. dimanche matin)
        if (timeToMin(s.horaires[i].fin) <= timeToMin(ref.pause_fin)) return;
        setPause(row, i, ref.pause_debut, ref.pause_fin); n++;
      });
      toast(`Coupure ${fmtTime(ref.pause_debut)} à ${fmtTime(ref.pause_fin)} appliquée à ${n} jour${n > 1 ? 's' : ''}. Pense à enregistrer.`);
    };
    $('#s-step').onchange = (e) => { s.creneau_minutes = Number(e.target.value); };
    $('#s-maxslot').oninput = (e) => { s.max_commandes_creneau = Math.max(1, Math.round(num(e.target.value, 1))); };
    $('#s-capa').oninput = (e) => { s.capacite_jour = Math.max(1, Math.round(num(e.target.value, 1))); };
    $$('[data-b]').forEach((inp) => inp.oninput = () => { s.boutique[inp.dataset.b] = inp.value; });
    $('#s-infos').oninput = (e) => { s.lieux[0].infos = e.target.value; };
    $('#s-conservation').oninput = (e) => { s.email_conservation = e.target.value; };
    $('#s-annulation').oninput = (e) => { s.email_annulation = e.target.value; };
    $('#s-acompte').oninput = (e) => { s.acompte_defaut = Math.max(0, round2(num(e.target.value, 0))); };
    $('#s-paiement').oninput = (e) => { s.paiement_texte = e.target.value; };
    $('#s-from').oninput = (e) => { s.email_expediteur = e.target.value.trim(); };
    $('#s-copie').onchange = (e) => { s.email_copie_boutique = e.target.checked; };
    $('#s-rjours').onchange = (e) => { s.rappel_jours = Number(e.target.value); };
    $('#s-rheure').onchange = (e) => { s.rappel_heure = e.target.value; };
    $('#s-ractif').onchange = (e) => { s.rappel_actif = e.target.checked; };
    // Aperçus avec une commande d'exemple et les réglages en cours de saisie
    const sampleOrder = () => {
      const o = S.orders.filter((x) => x.statut !== 'annulee' && itemsOf(x.id).length).sort((a, b) => acompteOf(b) - acompteOf(a))[0];
      return o || { id: 'exemple', numero: 'CMD-EXEMPLE', client_nom: 'Camille', date_retrait: addDays(today(), 2), creneau: '10:30', total_ttc: 34, acompte_montant: 10, paye: false, lieu_retrait: 'boutique' };
    };
    const withDraftSettings = (fn) => async () => { const keep = S.settings; S.settings = mergeSettings(s); try { await fn(); } finally { S.settings = keep; } };
    $('#pv-conf').onclick = withDraftSettings(() => previewEmail('confirmation', sampleOrder()));
    $('#pv-rappel').onclick = withDraftSettings(() => previewEmail('rappel', sampleOrder()));
    const persist = async (msg) => {
      for (const i of Object.keys(s.horaires)) {
        const h = s.horaires[i];
        if (h.ouvert && timeToMin(h.fin) <= timeToMin(h.debut)) { toast(`${JOURS[i]} : l’heure de fermeture doit être après l’heure d’ouverture`); return false; }
        if (h.ouvert && (h.pause_debut || h.pause_fin)) {
          if (!h.pause_debut || !h.pause_fin) { toast(`${JOURS[i]} : indique le début et la fin de la coupure`); return false; }
          const a = timeToMin(h.debut), b = timeToMin(h.pause_debut), c = timeToMin(h.pause_fin), d = timeToMin(h.fin);
          if (!(a < b && b < c && c < d)) { toast(`${JOURS[i]} : la coupure doit être entre l’ouverture et la fermeture, et finir après avoir commencé`); return false; }
        }
      }
      if (s.boutique.email && !isEmail(s.boutique.email)) { toast('L’email de la boutique n’est pas valide'); return false; }
      if (s.email_expediteur && !isEmail(s.email_expediteur)) { toast('L’adresse d’envoi des emails n’est pas valide'); return false; }
      if (s.rappel_actif && !S.settings.rappel_actif && !(await confirmDialog('Activer les rappels automatiques ?',
        `Un email partira chaque jour à partir de ${fmtTime(s.rappel_heure)} pour les commandes à retirer ${s.rappel_jours} jour${s.rappel_jours > 1 ? 's' : ''} plus tard. Vérifie d’abord l’aperçu du rappel et l’adresse des lieux de retrait.`, 'Activer'))) return false;
      const saved = await guard(() => store.saveSettings(s), 'Réglages non enregistrés');
      if (saved === undefined) return false;
      S.settings = mergeSettings(s); toast(msg || 'Réglages enregistrés'); return true;
    };
    $('#save-settings').onclick = () => persist();
    $('#add-closure').onclick = async () => {
      const debut = $('#c-debut').value; const fin = $('#c-fin').value || debut;
      if (!debut) { toast('Choisis la date de début'); $('#c-debut').focus(); return; }
      if (fin < debut) { toast('La date de fin est avant la date de début'); return; }
      s.fermetures = (s.fermetures || []).concat({ id: uid(), debut, fin, libelle: $('#c-lib').value.trim() });
      if (await persist('Fermeture ajoutée')) viewSettings();
    };
    $$('[data-delclosure]').forEach((b) => b.onclick = async () => {
      s.fermetures = s.fermetures.filter((f) => f.id !== b.dataset.delclosure);
      if (await persist('Fermeture supprimée')) viewSettings();
    });
    $('#add-ms').onclick = () => editMilestone(null);
    $$('[data-ms]').forEach((b) => b.onclick = () => editMilestone(b.dataset.ms));
    $('#backup').onclick = () => {
      const dump = { exported_at: new Date().toISOString(), products: S.products, customers: S.customers, orders: S.orders, items: S.items, milestones: S.milestones, productions: S.productions, settings: S.settings };
      download(`sauvegarde-commandes-${today()}.json`, JSON.stringify(dump, null, 2), 'application/json');
    };
    if (isOnline) {
      $('#logout').onclick = async () => { await store.signOut(); location.hash = ''; location.reload(); };
      $('#pass-form').onsubmit = async (e) => {
        e.preventDefault();
        const p1 = $('#new-pass').value; const p2 = $('#new-pass2').value;
        if (p1.length < 10) { toast('Le mot de passe doit faire au moins 10 caractères'); $('#new-pass').focus(); return; }
        if (p1 !== p2) { toast('Les deux mots de passe ne correspondent pas'); $('#new-pass2').focus(); return; }
        try { await store.changePassword(p1); $('#new-pass').value = ''; $('#new-pass2').value = ''; toast('Mot de passe changé'); }
        catch (err) { toast(authError(err)); }
      };
    } else {
      $('#reset-demo').onclick = async () => {
        if (!(await confirmDialog('Remettre les données d’exemple ?', 'Toutes les commandes et réglages saisis dans la démo seront remplacés.', 'Remettre les données', true))) return;
        await store.reset(); await loadData(); toast('Données d’exemple remises'); go('#/jour');
      };
      $('#restore-file').onchange = async (e) => {
        const f = e.target.files[0]; if (!f) return;
        try {
          const obj = JSON.parse(await f.text());
          if (!Array.isArray(obj.orders) || !Array.isArray(obj.products)) throw new Error('fichier non reconnu');
          if (!(await confirmDialog('Restaurer cette sauvegarde ?', 'Les données actuelles de la démo seront remplacées.', 'Restaurer', true))) return;
          await store.importAll({ products: obj.products, customers: obj.customers || [], orders: obj.orders, items: obj.items || [], milestones: obj.milestones || [], settings: obj.settings, seq: obj.orders.length });
          await loadData(); toast('Sauvegarde restaurée'); go('#/jour');
        } catch (err) { toast('Restauration impossible : ' + err.message); }
      };
    }
  }
  function editMilestone(id) {
    const m = id ? S.milestones.find((x) => x.id === id) : { nom: '', debut_commandes: '', fin_commandes: '', debut_retrait: '', fin_retrait: '', capacite_jour: '', notes: '' };
    openModal(id ? 'Modifier le temps fort' : 'Ajouter un temps fort', `
      <label class="field"><span>Nom <span class="req">*</span></span><input type="text" id="m-nom" value="${esc(m.nom)}" placeholder="Ex. Pâques"></label>
      <div class="grid-2">
        <label class="field"><span>Ouverture des commandes</span><input type="date" id="m-dc" value="${esc(m.debut_commandes || '')}"></label>
        <label class="field"><span>Date limite de commande</span><input type="date" id="m-fc" value="${esc(m.fin_commandes || '')}"></label>
        <label class="field"><span>Premier jour de retrait <span class="req">*</span></span><input type="date" id="m-dr" value="${esc(m.debut_retrait || '')}"></label>
        <label class="field"><span>Dernier jour de retrait</span><input type="date" id="m-fr" value="${esc(m.fin_retrait || '')}"></label>
      </div>
      <label class="field"><span>Gâteaux max par jour pendant le retrait</span><input type="number" min="1" id="m-cap" value="${esc(m.capacite_jour || '')}"></label>
      <label class="field"><span>Notes</span><textarea id="m-notes">${esc(m.notes || '')}</textarea></label>`,
      `${id ? `<button class="btn btn-danger" data-x="del" style="margin-right:auto">Supprimer</button>` : ''}
       <button class="btn" data-x="cancel">Retour</button><button class="btn btn-dark" data-x="ok">Enregistrer</button>`,
      (box) => {
        box.querySelector('[data-x="cancel"]').onclick = closeModal;
        const del = box.querySelector('[data-x="del"]');
        if (del) del.onclick = async () => {
          closeModal();
          if (!(await confirmDialog('Supprimer ce temps fort ?', `${esc(m.nom)} ne sera plus pris en compte dans la capacité.`, 'Supprimer', true))) return;
          await guard(async () => { await store.remove('milestones', id); S.milestones = S.milestones.filter((x) => x.id !== id); toast('Temps fort supprimé'); router(); });
        };
        box.querySelector('[data-x="ok"]').onclick = async () => {
          const nom = $('#m-nom', box).value.trim(); const dr = $('#m-dr', box).value;
          if (!nom || !dr) { toast('Indique le nom et le premier jour de retrait'); return; }
          const fr = $('#m-fr', box).value || dr; const dc = $('#m-dc', box).value || null; const fc = $('#m-fc', box).value || null;
          if (fr < dr || (dc && fc && fc < dc)) { toast('Une date de fin est avant sa date de début'); return; }
          const row = { nom, debut_commandes: dc, fin_commandes: fc, debut_retrait: dr, fin_retrait: fr,
            capacite_jour: $('#m-cap', box).value ? Math.round(num($('#m-cap', box).value)) : null, notes: $('#m-notes', box).value.trim() };
          if (id) row.id = id;
          const saved = await guard(() => store.upsert('milestones', row), 'Temps fort non enregistré');
          if (!saved) return;
          const i = S.milestones.findIndex((x) => x.id === saved.id);
          if (i >= 0) S.milestones[i] = saved; else S.milestones.push(saved);
          closeModal(); toast('Temps fort enregistré'); router();
        };
      });
  }

  /* ------------------------------------------------------------------
     Connexion (mode en ligne) et démarrage
     ------------------------------------------------------------------ */
  // Traduction des messages d'erreur courants de Supabase Auth
  function authError(err) {
    const m = String((err && err.message) || '').toLowerCase();
    if (m.includes('invalid login credentials')) return 'Email ou mot de passe incorrect.';
    if (m.includes('rate limit') || m.includes('only request this')) return 'Trop de demandes. Patiente quelques minutes (les emails sont limités à 2 par heure) ou connecte-toi avec ton mot de passe.';
    if (m.includes('email not confirmed')) return 'Ce compte n’est pas encore confirmé dans Supabase.';
    if (m.includes('signups not allowed') || m.includes('user not found')) return 'Cette adresse n’a pas de compte.';
    if (m.includes('should be different')) return 'Le nouveau mot de passe doit être différent de l’ancien.';
    if (m.includes('password')) return 'Mot de passe refusé : ' + err.message;
    return (err && err.message) || 'Erreur inconnue.';
  }

  function showLogin(message, mode) {
    $('#boot').hidden = true; $('#app').hidden = true;
    const box = $('#login'); box.hidden = false;
    const withPassword = mode !== 'lien';
    box.innerHTML = `
      <form class="login-card" id="login-form" novalidate>
        <img src="${esc(LOGO_SRC)}" alt="L'Atelier des Rêves">
        <h1>Commandes</h1>
        <p>${message ? esc(message) : (withPassword ? 'Connecte-toi avec ton email et ton mot de passe.' : 'Indique ton adresse email : tu recevras un lien pour te connecter.')}</p>
        <div class="segmented" role="group" aria-label="Mode de connexion" style="justify-self:center">
          <button type="button" data-mode="mdp" aria-pressed="${withPassword}">Mot de passe</button>
          <button type="button" data-mode="lien" aria-pressed="${!withPassword}">Lien par email</button>
        </div>
        <label class="field" style="text-align:left"><span>Email</span><input type="email" id="login-email" name="email" autocomplete="username" required></label>
        ${withPassword ? `
        <label class="field" style="text-align:left"><span>Mot de passe</span>
          <span style="position:relative;display:block">
            <input type="password" id="login-pass" name="password" autocomplete="current-password" required style="padding-right:100px">
            <button type="button" class="btn btn-sm btn-ghost pass-toggle" id="toggle-pass" aria-label="Afficher le mot de passe">Afficher</button>
          </span>
        </label>
        <button class="btn btn-dark" type="submit">Se connecter</button>` : `
        <button class="btn btn-dark" type="submit">Recevoir le lien de connexion</button>
        <p class="small muted" style="margin:0">Ouvre le lien dans ce même navigateur, sur cet appareil.</p>`}
        <p class="small" id="login-msg" role="status" style="min-height:1.4em"></p>
      </form>`;
    $$('[data-mode]', box).forEach((b) => b.onclick = () => {
      const email = $('#login-email').value;
      showLogin('', b.dataset.mode);
      $('#login-email').value = email;
    });
    const toggle = $('#toggle-pass');
    if (toggle) toggle.onclick = () => {
      const inp = $('#login-pass'); const show = inp.type === 'password';
      inp.type = show ? 'text' : 'password'; toggle.textContent = show ? 'Masquer' : 'Afficher';
    };
    let busy = false;
    $('#login-form').onsubmit = async (e) => {
      e.preventDefault();
      if (busy) return;
      const email = $('#login-email').value.trim().toLowerCase();
      const msg = $('#login-msg');
      if (!email) { msg.textContent = 'Indique ton adresse email.'; $('#login-email').focus(); return; }
      busy = true;
      try {
        if (withPassword) {
          const pass = $('#login-pass').value;
          if (!pass) { msg.textContent = 'Indique ton mot de passe.'; $('#login-pass').focus(); return; }
          msg.textContent = 'Connexion en cours…';
          await store.signInPassword(email, pass);
          location.reload();
        } else {
          msg.textContent = 'Envoi en cours…';
          await store.sendLink(email);
          msg.textContent = 'Lien envoyé. Ouvre l’email sur cet appareil, dans ce navigateur.';
        }
      } catch (err) {
        msg.textContent = authError(err);
      } finally { busy = false; }
    };
    $('#login-email').focus();
  }

  async function loadData() {
    const d = await store.loadAll();
    Object.assign(S, { products: d.products || [], customers: d.customers || [], orders: d.orders || [], items: d.items || [], milestones: d.milestones || [], productions: d.productions || [], settings: mergeSettings(d.settings) });
    S.productions.forEach((x) => { x.parts = Number(x.parts) || 0; });
    S.orders.forEach((o) => { ['total_ht', 'total_tva', 'total_ttc'].forEach((k) => { o[k] = Number(o[k]) || 0; }); });
    S.items.forEach((i) => { ['prix_unitaire_ht', 'prix_unitaire_ttc', 'tva', 'total_ht', 'total_ttc', 'quantite'].forEach((k) => { i[k] = Number(i[k]) || 0; }); });
    S.products.forEach((p) => { p.tva = Number(p.tva); if (p.prix_ttc != null) p.prix_ttc = Number(p.prix_ttc); if (p.prix_ht_pro != null) p.prix_ht_pro = Number(p.prix_ht_pro); if (p.nb_parts != null) p.nb_parts = Number(p.nb_parts); });
  }

  /* ------------------------------------------------------------------
     Détection d'une nouvelle version publiée
     L'appli reste souvent ouverte toute la journée sur la tablette :
     elle compare régulièrement son numéro à celui de version.json en ligne
     et propose de se mettre à jour (jamais de rechargement imposé).
     ------------------------------------------------------------------ */
  let updateShown = false;
  async function checkForUpdate() {
    if (updateShown || document.hidden) return;
    try {
      const res = await fetch('version.json?t=' + Date.now(), { cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      if (data && data.version && data.version !== APP_VERSION) showUpdateBanner(data.version);
    } catch (e) { /* hors ligne ou fichier absent : on réessaiera plus tard */ }
  }
  function showUpdateBanner(newVersion) {
    updateShown = true;
    const bar = document.createElement('div');
    bar.className = 'update-banner';
    bar.setAttribute('role', 'status');
    bar.innerHTML = `<span>Nouvelle version disponible</span><button type="button" class="btn btn-sm btn-primary">Mettre à jour</button>`;
    bar.querySelector('button').onclick = async () => {
      if (leaveGuard && !leaveGuard()) {
        const ok = await confirmDialog('Mettre à jour maintenant ?', 'La commande en cours n’est pas enregistrée. Enregistre-la d’abord, ou accepte de perdre ce qui a été saisi.', 'Mettre à jour quand même', true);
        if (!ok) return;
      }
      const url = location.pathname + '?maj=' + encodeURIComponent(newVersion) + location.hash;
      location.replace(url);
    };
    document.body.appendChild(bar);
  }
  function startUpdateWatch() {
    if (location.search.includes('maj=')) history.replaceState(null, '', location.pathname + location.hash);
    setTimeout(checkForUpdate, 5000);
    setInterval(checkForUpdate, 10 * 60 * 1000);           // toutes les 10 minutes
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate(); }); // au réveil de la tablette
  }

  async function start() {
    try {
      const { user } = await store.init();
      if (!user) { showLogin(); return; }
      S.user = user;
      await loadData();
    } catch (e) {
      console.error(e);
      if (e && e.code === 'not_admin') { if (store.signOut) await store.signOut(); showLogin('Ce compte n’est pas autorisé. Vérifie l’adresse ou demande à l’ajouter.'); return; }
      $('#boot').hidden = true;
      document.body.insertAdjacentHTML('beforeend', `<div class="login"><div class="login-card"><img src="${esc(LOGO_SRC)}" alt=""><h1>Connexion impossible</h1><p>${esc(e.message || 'Erreur inconnue')}</p><button class="btn btn-dark" onclick="location.reload()">Réessayer</button></div></div>`);
      return;
    }
    $('#boot').hidden = true; $('#login').hidden = true; $('#app').hidden = false;
    if (!location.hash) history.replaceState(null, '', '#/jour');
    router();
    startUpdateWatch();
  }
  start();
})();
