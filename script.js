// ===== VERSIONE DELLA PAGINA =====
// Per aggiornare il sito basta cambiare il numero in version.json (qui non c'e' piu' niente da cambiare).
// Il numero della versione che sta girando arriva dal caricatore in index.html (variabile V).
const VERSIONE_PAGINA = (typeof V !== 'undefined' && V) ? String(V) : '';

document.addEventListener('DOMContentLoaded', function () {

    const norm = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9 ]/g, '').replace(/\s+/g, ' ').trim();

    function gestisciAvviso() {
        const box = document.getElementById("messaggioAvviso");
        box.style.display = box.textContent.trim() !== "" ? "block" : "none";
    }
    gestisciAvviso();

    const motoscafoSelect = document.getElementById('motoscafo');
    const dataInput = document.getElementById('dataMotoscafo');
    const outputMotoscafo = document.getElementById('outputMotoscafo');

    const dataServizio = document.getElementById('dataServizio');
    const outputServizio = document.getElementById('outputServizio');

    // ===== ARGOS: griglia di numeri, un tocco = turno =====
    const grigliaNum = document.getElementById('grigliaMotoscafi');
    const filtro = document.getElementById('filtroMotoscafo');
    const btnTutti = document.getElementById('verificaTutti');
    let scelta = null;                 // numero del motoscafo oppure 'TUTTI'
    let tokenArgos = 0;
    Array.from(motoscafoSelect.options).map(o => o.value).filter(Boolean).forEach(n => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = /^N/i.test(n) ? 'num-btn n' : 'num-btn'; b.textContent = n; b.dataset.n = n;
        b.addEventListener('click', () => { scelta = n; mostraArgos(); });
        grigliaNum.appendChild(b);
    });
    filtro.addEventListener('input', () => {
        const q = norm(filtro.value).replace(/ /g, '');
        grigliaNum.querySelectorAll('.num-btn').forEach(b => { b.style.display = norm(b.dataset.n).startsWith(q) ? '' : 'none'; });
    });
    btnTutti.addEventListener('click', () => { scelta = 'TUTTI'; mostraArgos(); });
    dataInput.addEventListener('change', mostraArgos);

    function messaggioVuoto(date, data, cosa) {
        const f = s => s.split('-').reverse().join('/');
        if (!date.length) return `<div class="vuoto">Non ci sono ancora dati ${cosa}.</div>`;
        const min = date.reduce((a, b) => a < b ? a : b), max = date.reduce((a, b) => a > b ? a : b);
        return `<div class="vuoto">Per il ${f(data)} i dati ${cosa} non sono ancora caricati.<br>Disponibili dal ${f(min)} al ${f(max)}.</div>`;
    }

    function spezzaTurno(t) {                           // "TRONCHETTO 8-18 (SALUTE 8-20)" -> principale + parte tra parentesi
        const m = /^(.*?)\s*(\(.*\))\s*$/.exec(String(t));
        return m && m[1] ? { main: m[1], extra: m[2] } : { main: String(t), extra: '' };
    }

    function cartaTurno(mezzo, data, turno) {          // il riquadro grande con il turno del giorno
        const [y, m, d] = data.split('-').map(Number), dt = new Date(y, m - 1, d);
        const quando = dt.toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
        const o = new Date(), diff = Math.round((dt - new Date(o.getFullYear(), o.getMonth(), o.getDate())) / 86400000);
        const chip = ({ '0': 'Oggi', '1': 'Domani', '-1': 'Ieri' })[diff];
        const stato = !turno ? 'nessuno' : /riposo|ferie|libero|malattia|assente/i.test(turno) ? 'riposo' : '';
        const sp = turno ? spezzaTurno(turno) : null;
        return `<div class="risultato ${stato}"><div class="a-top"><span>${quando}</span>${chip ? `<i class="r-chip">${chip}</i>` : ''}</div>` +
            `<div class="a-num${/^N/i.test(mezzo) ? ' n' : ''}"><small>Motoscafo</small><b>${esc(mezzo)}</b></div>` +
            `<div class="rt">${sp ? esc(sp.main) + (sp.extra ? `<small>${esc(sp.extra)}</small>` : '') : 'Nessun turno per questo motoscafo'}</div></div>`;
    }

    function prossimiGiorni(turni, mezzo, data) {       // i 6 giorni dopo la data scelta, uno per riga
        const mio = new Map(turni.filter(x => x.motoscafo === mezzo).map(x => [x.data, x.turno]));
        const [y, m, d] = data.split('-').map(Number);
        let righe = '';
        for (let k = 1; k <= 6; k++) {
            const dt = new Date(y, m - 1, d + k), t = mio.get(isoData(dt));
            const cl = !t ? ' vuota' : /riposo|ferie|libero|malattia|assente/i.test(t) ? ' riposo' : '';
            const sp = t ? spezzaTurno(t) : { main: '\u2013', extra: '' };
            righe += `<div class="p-gg${cl}"><span class="p-n">${dt.getDate()}</span><div class="p-c">` +
                `<span class="p-d">${dt.toLocaleDateString('it-IT', { weekday: 'long' })}</span><b>${esc(sp.main)}</b>` +
                `${sp.extra ? `<em>${esc(sp.extra)}</em>` : ''}</div></div>`;
        }
        return `<div class="prossimi"><div class="pt">Prossimi giorni</div><div class="p-griglia">${righe}</div></div>`;
    }

    async function mostraArgos() {
        grigliaNum.querySelectorAll('.num-btn').forEach(b => b.classList.toggle('attivo', b.dataset.n === scelta));
        btnTutti.classList.toggle('attivo', scelta === 'TUTTI');
        if (!scelta) return;
        const data = dataInput.value;
        if (!data) { outputMotoscafo.textContent = 'Scegli prima la data (in alto).'; return; }
        const id = ++tokenArgos;
        try {
            const turni = await (await fetch('turni.json', { cache: 'no-store' })).json();
            if (id !== tokenArgos) return;
            const del = turni.filter(t => t.data === data);
            if (!del.length) { outputMotoscafo.innerHTML = messaggioVuoto(turni.map(t => t.data), data, 'dei turni'); return; }
            if (scelta === 'TUTTI') {
                const ordine = Array.from(motoscafoSelect.options).map(o => o.value).filter(Boolean);
                const righe = ordine.map(m => {
                    const t = del.find(x => x.motoscafo === m);
                    return `<tr><td>${m}</td><td>${t && t.turno ? esc(t.turno) : '-'}</td></tr>`;
                }).join('');
                outputMotoscafo.innerHTML = `<div class="table-wrapper"><div class="data-title">${formatDate(data)}</div>
                    <table><thead><tr><th>Num</th><th>Turno</th></tr></thead><tbody>${righe}</tbody></table></div>`;
            } else {
                const t = del.find(x => x.motoscafo === scelta);
                outputMotoscafo.innerHTML = cartaTurno(scelta, data, t && t.turno) + prossimiGiorni(turni, scelta, data);
                outputMotoscafo.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        } catch (e) {
            outputMotoscafo.textContent = 'Errore nel caricamento dei dati.';
        }
    }

    // Frase da mostrare sotto l'orario di ogni gruppo della tabella APT (vuota = nessuna frase)
    const FRASI_APT = {
        '07-18': 'RISPONDE DALLE 7 ALLE 8:30',
        '07-24': 'RISPONDE DALLE 8:31 ALLE 10:00'
    };

    async function renderServizio(servizio, data, outputServizio) {
        try {
            const response = await fetch('salute_apt.json', { cache: 'no-store' });
            const turni = await response.json();

            if (servizio === "SALUTE") {

                const filtrati = turni.filter(r =>
                    r.data === data &&
                    r.servizio === "SALUTE" &&
                    r.num.trim() !== "" &&
                    r.inizio.trim() !== "" &&
                    r.fine.trim() !== ""
                );

                if (filtrati.length === 0) {
                    outputServizio.innerHTML = messaggioVuoto(turni.filter(r => r.servizio === "SALUTE" && r.num && r.num.trim() !== "").map(r => r.data), data, 'SALUTE');
                    return;
                }

                function coloreFascia(inizio, fine) {
                    const fascia = `${inizio}-${fine}`;
                    switch (fascia) {
                        case "08-20": return "verde";
                        case "08-18": return "arancio";
                        case "18-20": return "blu";
                        case "18-24": return "viola";
                        case "08-24": return "giallo";
                        default: return "";
                    }
                }

                const haNote = filtrati.some(r => r.nota && r.nota.trim() !== "");
                let righe = "";

                filtrati.forEach(r => {
                    const inizio = r.inizio.padStart(2, "0");
                    const fine = r.fine.padStart(2, "0");

                    const fascia = `${inizio}-${fine}`;
                    const colore = coloreFascia(inizio, fine);

                    righe += `
                        <tr class="${colore}">
                            <td>${r.num}</td>
                            <td>${fascia}</td>
                            ${haNote ? `<td class="nota-cella">${r.nota ? `<span class="chip-nota">${esc(r.nota)}</span>` : ""}</td>` : ""}
                        </tr>
                    `;
                });

                outputServizio.innerHTML = `
                    <div class="table-wrapper" data-servizio="${servizio}">
                        <div class="data-title">${formatDate(data)}</div>
                        <table>
                            <thead>
                                <tr>
                                    <th>Num</th>
                                    <th>Orario</th>
                                    ${haNote ? "<th>Note</th>" : ""}
                                </tr>
                            </thead>
                            <tbody>${righe}</tbody>
                        </table>
                    </div>
                `;

                return;
            }

            const finali = turni.filter(r =>
                r.data === data &&
                r.num &&
                r.num.trim() !== "" &&
                (
                    r.servizio === servizio ||
                    (servizio === "APT" && r.servizio === "EXTRA APT")
                )
            );

            if (finali.length === 0) {
                outputServizio.innerHTML = messaggioVuoto(turni.filter(r => (r.servizio === "APT" || r.servizio === "EXTRA APT") && r.num && r.num.trim() !== "").map(r => r.data), data, servizio);
                return;
            }

            const haNote = finali.some(r => r.nota && r.nota.trim() !== "");

            function coloreRiga(r) {
                const ini = r.inizio.padStart(2, "0");
                const fin = r.fine.padStart(2, "0");
                let colore = "";
                if (servizio === "APT") {
                    if (ini === "07" && fin === "18") colore = "verde";
                    if (ini === "07" && fin === "24") colore = "arancio";
                    if (r.servizio === "EXTRA APT") colore = "giallo";
                    if (/excelsior/i.test(r.nota || "")) colore = "giallo";
                }
                return colore;
            }

            let righeTotali = "";
            let i = 0;

            while (i < finali.length) {

                const r = finali[i];
                const orarioCompleto = `${r.inizio.padStart(2, "0")} → ${r.fine.padStart(2, "0")}`;
                const colore = coloreRiga(r);
                const fraseApt = (servizio === "APT" && (colore === "verde" || colore === "arancio"))
                    ? (FRASI_APT[`${r.inizio.padStart(2, "0")}-${r.fine.padStart(2, "0")}`] || "") : "";

                // raggruppa le barche consecutive con stesso orario e stesso colore
                let j = i;
                while (
                    j < finali.length &&
                    finali[j].inizio === r.inizio &&
                    finali[j].fine === r.fine &&
                    finali[j].servizio === r.servizio &&
                    coloreRiga(finali[j]) === colore
                ) {
                    j++;
                }

                const rowspan = j - i;

                for (let k = i; k < j; k++) {
                    const riga = finali[k];
                    const cellaNota = haNote
                        ? `<td class="nota-cella">${riga.nota ? `<span class="chip-nota">${esc(riga.nota)}</span>` : ""}</td>`
                        : "";

                    if (k === i) {
                        righeTotali += `
                            <tr class="${colore}">
                                <td>${riga.num}</td>
                                <td rowspan="${rowspan}" class="orario-unico">${orarioCompleto}${fraseApt ? `<span class="orario-frase">${esc(fraseApt)}</span>` : ""}</td>
                                ${cellaNota}
                            </tr>
                        `;
                    } else {
                        righeTotali += `
                            <tr class="${colore}">
                                <td>${riga.num}</td>
                                ${cellaNota}
                            </tr>
                        `;
                    }
                }

                i = j;
            }

            outputServizio.innerHTML = `
                <div class="table-wrapper" data-servizio="${servizio}">
                    <div class="data-title">${formatDate(data)}</div>
                    <table>
                        <thead>
                            <tr>
                                <th>Num</th>
                                <th>Orario</th>
                                ${haNote ? "<th>Note</th>" : ""}
                            </tr>
                        </thead>
                        <tbody>${righeTotali}</tbody>
                    </table>
                </div>
            `;

        } catch (error) {
            outputServizio.textContent = "Errore nel caricamento dei dati.";
        }
    }

    // ===== SALUTE / APT: un tocco = tabella =====
    const segServizio = document.getElementById('segServizio');
    let servizioCorrente = null, tokenServ = 0;
    segServizio.querySelectorAll('button').forEach(b =>
        b.addEventListener('click', () => { servizioCorrente = b.dataset.s; mostraServizi(); }));
    async function mostraServizi() {
        segServizio.querySelectorAll('button').forEach(b => b.classList.toggle('attivo', b.dataset.s === servizioCorrente));
        if (!servizioCorrente) return;
        const data = dataServizio.value;
        if (!data) { outputServizio.textContent = 'Scegli prima la data (in alto).'; return; }
        const id = ++tokenServ;
        preparaSePossibile(data);
        outputServizio.innerHTML = '';
        for (const s of (servizioCorrente === 'BOTH' ? ['APT', 'SALUTE'] : [servizioCorrente])) {
            const t = document.createElement('div');
            outputServizio.appendChild(t);
            await renderServizio(s, data, t);
            if (id !== tokenServ) return;
        }
    }

    function esc(t) {
        return String(t == null ? "" : t)
            .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    }

    function formatDate(s) {
        const [y, m, d] = s.split('-').map(Number);
        const t = new Date(y, m - 1, d).toLocaleDateString('it-IT',
            { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });
        return t.charAt(0).toUpperCase() + t.slice(1);
    }

    // ===== TARIFFE: bottoni hotel, un tocco = tariffe =====
    const hotelSelect = document.getElementById("hotelSelect");     // resta nascosto: e' l'elenco degli hotel
    const grigliaHotel = document.getElementById("grigliaHotel");
    const filtroHotel = document.getElementById("filtroHotel");
    const risultatiTariffe = document.getElementById("risultatiTariffe");
    const hotelList = Array.from(hotelSelect.options).map(o => o.value).filter(v => v !== "");
    let datiTariffe = null, hotelScelto = null;

    hotelList.forEach(h => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'hotel-btn'; b.textContent = h; b.dataset.h = h;
        b.addEventListener('click', () => {
            hotelScelto = h;
            mostraTariffe(true);
        });
        grigliaHotel.appendChild(b);
    });
    filtroHotel.addEventListener('input', () => {
        const q = norm(filtroHotel.value);
        grigliaHotel.querySelectorAll('.hotel-btn').forEach(b => { b.style.display = norm(b.dataset.h).includes(q) ? '' : 'none'; });
    });

    async function mostraTariffe(scorri) {
        grigliaHotel.querySelectorAll('.hotel-btn').forEach(b => b.classList.toggle('attivo', b.dataset.h === hotelScelto));
        if (!hotelScelto) { risultatiTariffe.innerHTML = ''; return; }
        try {
            if (!datiTariffe) datiTariffe = await (await fetch("tariffe.json", { cache: "no-store" })).json();
        } catch (e) {
            risultatiTariffe.innerHTML = "<p style='color:#ff6b6b;'>Errore nel caricamento delle tariffe.</p>";
            return;
        }
        const visibili = datiTariffe.tariffe.filter(t => t.hotel === hotelScelto);   // tutto l'elenco, nell'ordine del file
        if (!visibili.length) { risultatiTariffe.innerHTML = "<p style='color:#ff6b6b;'>Nessuna tariffa trovata.</p>"; return; }

        // supplementi: righe che non appartengono a nessun hotel (la prima e' l'intestazione)
        const suppl = datiTariffe.tariffe.filter(t => !hotelList.includes(t.hotel) && !(t.hotel.trim() === "" && t.destinazione.trim() === ""))
            .filter(t => t.hotel.trim().toUpperCase() !== "SUPPLEMENTO");

        let html = `<h4 style="margin:15px 0 8px; text-align:center;">Tariffe per ${esc(hotelScelto)}</h4>`;
        if (suppl.length) {
            html += `<div class="suppl"><div class="suppl-t">SUPPLEMENTI</div>` +
                suppl.map(s => `<span>${esc(s.hotel)} <b>${esc(s.destinazione)}</b></span>`).join('') + `</div>`;
        }
        {
            html += `<table><thead><tr><th>Destinazione</th><th>Importo (1-4 PAX)</th></tr></thead><tbody>` +
                visibili.map((t, i) => {
                    const ok = t.importo && t.importo !== "";
                    return `<tr class="${i % 2 === 0 ? 'riga-pari' : 'riga-dispari'}${ok ? '' : ' senza-prezzo'}">
                        <td>${esc(t.destinazione)}</td><td class="imp">${ok ? esc(t.importo) : '-'}</td></tr>`;
                }).join('') + `</tbody></table>`;
        }
        risultatiTariffe.innerHTML = html;
        if (scorri) risultatiTariffe.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    // ===== RICERCA VOCALE =====
    const UNITA = { zero: 0, uno: 1, un: 1, due: 2, tre: 3, quattro: 4, cinque: 5, sei: 6, sette: 7, otto: 8, nove: 9, dieci: 10, undici: 11,
        dodici: 12, tredici: 13, quattordici: 14, quindici: 15, sedici: 16, diciassette: 17, diciotto: 18, diciannove: 19,
        venti: 20, trenta: 30, quaranta: 40, cinquanta: 50, sessanta: 60, settanta: 70, ottanta: 80, novanta: 90 };
    const TOKEN = Object.keys(UNITA).concat('cento').sort((a, b) => b.length - a.length);
    function paroleANumero(t) {          // "centocinquantasei" -> 156, "uno tre" / "unotre" -> 13
        let s = t.toLowerCase().replace(/[^a-z]/g, ' ').split(/\s+/).filter(p => p && p !== 'e').join('');
        s = s.replace(/(vent|trent|quarant|cinquant|sessant|settant|ottant|novant)(uno|otto)/g, (m, a, b) => a + (a === 'vent' ? 'i' : 'a') + b);
        const tok = [];
        while (s) {
            const k = TOKEN.find(x => s.startsWith(x));
            if (!k) return '';
            tok.push(k); s = s.slice(k.length);
        }
        if (!tok.length) return '';
        if (tok.length > 1 && tok.every(k => UNITA[k] !== undefined && UNITA[k] < 10)) return tok.map(k => UNITA[k]).join('');
        let cur = 0;
        tok.forEach(k => { cur = k === 'cento' ? (cur || 1) * 100 : cur + UNITA[k]; });
        return String(cur);
    }
    function candidatoMotoscafo(t) {      // '' se non riesce a capire
        const u = t.toUpperCase().replace(/\b(ENNE|NOLO|NOLEGGIO)\b/g, 'N').replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
        const n = u.match(/^N(?: |(?=\d))(.*)$/);   // la N deve essere staccata (non 'nove', 'novanta')
        const prefisso = n ? 'N' : '';
        const resto = n ? n[1] : u;
        if (/^[0-9 ]+$/.test(resto) && resto) return prefisso + resto.replace(/ /g, '');
        const p = paroleANumero(resto);
        return p ? prefisso + p : '';
    }

    // ===== COMANDO VOCALE ARGOS: "tredici domani", "nolo diciotto 5 novembre" =====
    const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
    const GIORNI = ['domenica', 'lunedi', 'martedi', 'mercoledi', 'giovedi', 'venerdi', 'sabato'];
    const FILLER = ['turno', 'turni', 'del', 'di', 'il', 'la', 'lo', 'le', 'per', 'taxi', 'motoscafo', 'argos', 'giorno', 'numero', 'vedi', 'mostra', 'dammi',
        'cerca', 'quando', 'che', 'a', 'in', 'al', 'dal', 'dei', 'della', 'del', 'prossimo', 'oggi', 'domani', 'dopodomani', 'ieri'].concat(GIORNI);
    const isoData = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    // -> { data: 'AAAA-MM-GG' | null, md: [mese, giorno, anno|null] | null, resto: 'testo senza la data' }
    function parseData(testo, oggi) {
        oggi = oggi || new Date();
        const base = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate());
        const piu = n => { const d = new Date(base); d.setDate(d.getDate() + n); return isoData(d); };
        const t = ' ' + testo.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\/\-. ]/g, ' ').replace(/\s+/g, ' ').trim() + ' ';
        for (const [w, n] of [[' dopodomani ', 2], [' domani ', 1], [' oggi ', 0], [' ieri ', -1]])
            if (t.includes(w)) return { data: piu(n), md: null, resto: t.replace(w, ' ').trim() };
        let m = t.match(/ (\d{1,2})[\/\-.](\d{1,2})(?:[\/\-.](\d{2,4}))? /);
        if (m && +m[1] >= 1 && +m[1] <= 31 && +m[2] >= 1 && +m[2] <= 12)
            return { data: null, md: [+m[2] - 1, +m[1], m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : null], resto: t.replace(m[0], ' ').trim() };
        const p = t.trim().split(' '), i = p.findIndex(x => MESI.includes(x));
        if (i > 0) {
            const tok = p[i - 1];
            const giorno = /^\d{1,2}$/.test(tok) ? +tok : tok === 'primo' ? 1 : +paroleANumero(tok) || 0;
            if (giorno >= 1 && giorno <= 31) {
                const anno = p[i + 1] && /^20\d\d$/.test(p[i + 1]) ? +p[i + 1] : null;
                const resto = p.filter((_, k) => k !== i - 1 && k !== i && !(anno && k === i + 1)).join(' ');
                return { data: null, md: [MESI.indexOf(p[i]), giorno, anno], resto };
            }
        }
        const g = p.findIndex(x => GIORNI.includes(x));
        if (g >= 0) return { data: piu((GIORNI.indexOf(p[g]) - base.getDay() + 7) % 7), md: null, resto: p.filter((_, k) => k !== g).join(' ') };
        return { data: null, md: null, resto: t.trim() };
    }
    async function comandoArgos(alternative) {
        const esistenti = Array.from(grigliaNum.querySelectorAll('.num-btn')).map(b => b.dataset.n);
        let scelto = null, punti = 0;
        for (const a of alternative) {
            const d = parseData(a);
            const parole = d.resto.split(' ').filter(x => x && !FILLER.includes(x));
            const boat = candidatoMotoscafo(parole.join(' '));
            const p = (esistenti.includes(boat) ? 2 : boat ? 1 : 0) + (d.data || d.md ? 2 : 0);
            if (p > punti) { punti = p; scelto = { d, boat }; }
        }
        if (!scelto) { outputMotoscafo.textContent = 'Non ho capito «' + (alternative[0] || '') + '». Prova a dire per esempio: «tredici domani».'; return; }
        const { d, boat } = scelto;
        const data = await risolviData(d, 'turni.json', () => true);
        if (data) impostaData(data);
        else if (!dataGlobale.value) impostaData(isoData(new Date()));
        if (boat) {
            filtro.value = boat; filtro.dispatchEvent(new Event('input'));
            if (esistenti.includes(boat)) scelta = boat;
            else { outputMotoscafo.textContent = 'Il motoscafo «' + boat + '» non esiste.'; return; }
        }
        if (scelta) mostraArgos();
        else outputMotoscafo.textContent = 'Data impostata: ' + formatDate(dataInput.value) + '. Ora scegli il motoscafo.';
    }
    // giorno e mese detti senza anno: scelgo l'anno in cui i dati esistono
    async function risolviData(d, file, haDati) {
        if (d.data) return d.data;
        if (!d.md) return null;
        const [mese, giorno, anno] = d.md, ay = new Date().getFullYear();
        let righe = [];
        try { righe = await (await fetch(file, { cache: 'no-store' })).json(); } catch (e) { /* si usa l'anno in corso */ }
        const anni = anno ? [anno] : [ay, ay + 1, ay - 1];
        for (const y of anni) { const c = isoData(new Date(y, mese, giorno)); if (righe.some(r => r.data === c && haDati(r))) return c; }
        return isoData(new Date(anni[0], mese, giorno));
    }
    // "apt domani", "salute 5 novembre", "tutte e due oggi"
    async function comandoServizi(alternative) {
        let scelto = null, punti = 0;
        for (const a of alternative) {
            const d = parseData(a), t = ' ' + d.resto.replace(/\./g, '') + ' ';
            const apt = /\b(apt|a ?p ?t|a pi ti)\b/.test(t), salute = /\bsalute\b/.test(t);
            const tutte = /\b(tutte|tutti|entrambe|entrambi|ambedue|due|insieme)\b/.test(t) || (apt && salute);
            const servizio = tutte ? 'BOTH' : apt ? 'APT' : salute ? 'SALUTE' : null;
            const p = (servizio ? 2 : 0) + (d.data || d.md ? 2 : 0);
            if (p > punti) { punti = p; scelto = { d, servizio }; }
        }
        if (!scelto) { outputServizio.textContent = 'Non ho capito «' + (alternative[0] || '') + '». Prova a dire per esempio: «apt domani».'; return; }
        const data = await risolviData(scelto.d, 'salute_apt.json', r => r.num && r.num.trim() !== '');
        if (data) impostaData(data);
        else if (!dataGlobale.value) impostaData(isoData(new Date()));
        servizioCorrente = scelto.servizio || servizioCorrente || 'BOTH';
        mostraServizi();
    }
    // ===== TARIFFE AGENZIE: interruttore Hotel | Agenzie, un tocco = tariffe =====
    // Compare solo se esiste il file tariffe_agenzie.json; senza quel file l'app mostra solo gli hotel.
    const selTariffe = document.getElementById('selTariffe');
    const tarHotel = document.getElementById('tarHotel');
    const tarAgenzie = document.getElementById('tarAgenzie');
    const grigliaAgenzia = document.getElementById('grigliaAgenzia');
    const filtroAgenzia = document.getElementById('filtroAgenzia');
    const risultatiAgenzia = document.getElementById('risultatiAgenzia');
    let datiAgenzie = null, agenziaScelta = null;

    const euro = n => '€ ' + (Number.isInteger(n) ? n : n.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    const euroOTesto = v => (typeof v === 'number') ? euro(v) : esc(v);

    function mostraAgenzia(scorri) {
        grigliaAgenzia.querySelectorAll('.hotel-btn').forEach(b => b.classList.toggle('attivo', b.dataset.h === agenziaScelta));
        const ag = datiAgenzie && datiAgenzie.agenzie.find(a => a.nome === agenziaScelta);
        if (!ag) { risultatiAgenzia.innerHTML = ''; return; }
        const l = datiAgenzie.listini[ag.listino], m = ag.maggiorazione || 0;
        const righe = l.tratte.map(t => {
            let prezzo = `<span class="tr-p">${euro(t.prezzo)}</span>`;
            if (m) prezzo += `<span class="tr-m">+${m}% = ${euro(Math.round(t.prezzo * (100 + m)) / 100)}</span>`;
            else if (t.listino) prezzo += `<span class="tr-m">listino ${euro(t.listino)}</span>`;
            const extra = [t.pax != null ? 'pax extra ' + euro(t.pax) : '', t.bag != null ? 'bagaglio extra ' + euro(t.bag) : ''].filter(Boolean).join(' · ');
            return `<div class="tr-riga" data-q="${esc(norm(t.n + ' ' + t.da + ' ' + t.a))}"><span class="tr-n">${esc(t.n)}</span>` +
                `<div class="tr-testo"><span class="tr-da">${esc(t.da)}</span><span class="tr-a">${esc(t.a)}</span>${extra ? `<span class="tr-x">${esc(extra)}</span>` : ''}</div>` +
                `<div class="tr-prezzo">${prezzo}</div></div>`;
        }).join('');
        let html = `<div class="tr-ag"><div class="tr-intest"><h4>${esc(ag.nome)}</h4>` +
            `<p>Valido dal ${esc(ag.valido_dal)} al ${esc(ag.valido_al)}${ag.data_documento ? ' · documento del ' + esc(ag.data_documento) : ''}<br>${esc(l.portata)}</p>` +
            `${ag.avviso ? `<div class="tr-avviso">${esc(ag.avviso)}</div>` : ''}</div>` +
            `<input type="text" id="filtroTratta" placeholder="Cerca la tratta (es. aeroporto, murano)" autocomplete="off">` +
            `<div class="tr-conta" id="trConta"></div>` +
            `<div class="tr-lista" id="trLista">${righe}</div><div class="tr-nessuna" id="trNessuna" hidden>Nessuna tratta trovata.</div>`;
        if (l.supplementi.length) {
            html += `<div class="tr-blocco"><h5 class="tr-titolo">Supplementi</h5>` +
                l.supplementi.map(s => `<div class="tr-sup"><span>${esc(s.testo)}</span><b>${euroOTesto(s.importo)}</b></div>`).join('') + `</div>`;
        }
        if (l.oraria.length) {
            html += `<div class="tr-blocco"><h5 class="tr-titolo">Servizio a disposizione oraria</h5>` +
                l.oraria.map(o => `<div class="tr-sup"><span>${esc(o.testo)}${o.extra != null ? `<small>+ ${euro(o.extra)} per ogni passeggero in più</small>` : ''}</span>` +
                    `<b>${euro(o.prezzo)}${o.listino ? `<small>listino ${euro(o.listino)}</small>` : ''}</b></div>`).join('') +
                (l.notturno ? `<div class="tr-sup tr-nott"><span>${esc(l.notturno)}</span></div>` : '') + `</div>`;
        }
        if (l.note.length) {
            html += `<details class="tr-note"><summary>Note e condizioni</summary><ul>${l.note.map(n => `<li>${esc(n)}</li>`).join('')}</ul></details>`;
        }
        risultatiAgenzia.innerHTML = html + `</div>`;
        const conta = n => { document.getElementById('trConta').textContent = n + ' tratte · prezzo per un motoscafo, fino a 6 passeggeri'; };
        conta(l.tratte.length);
        const cerca = document.getElementById('filtroTratta');
        cerca.addEventListener('input', () => {
            const q = norm(cerca.value); let n = 0;
            risultatiAgenzia.querySelectorAll('.tr-riga').forEach(r => { const ok = !q || r.dataset.q.includes(q); r.hidden = !ok; if (ok) n++; });
            document.getElementById('trNessuna').hidden = n > 0;
            conta(q ? n + ' di ' + l.tratte.length : l.tratte.length);
        });
        if (scorri) risultatiAgenzia.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    function agenziaDaVoce(alternative) {
        if (!datiAgenzie) return;
        const nomi = datiAgenzie.agenzie.map(a => a.nome);
        let scelto = alternative[0] || '';
        for (const a of alternative) { const q = norm(a); if (q && nomi.some(n => norm(n).includes(q))) { scelto = a; break; } }
        filtroAgenzia.value = norm(scelto);
        filtroAgenzia.dispatchEvent(new Event('input'));
        const visibili = Array.from(grigliaAgenzia.querySelectorAll('.hotel-btn')).filter(b => b.style.display !== 'none');
        if (visibili.length === 1) visibili[0].click();
    }
    if (selTariffe && tarAgenzie) {
        selTariffe.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
            selTariffe.querySelectorAll('button').forEach(x => x.classList.toggle('attivo', x === b));
            tarHotel.hidden = b.dataset.t !== 'H'; tarAgenzie.hidden = b.dataset.t !== 'A';
        }));
        filtroAgenzia.addEventListener('input', () => {
            const q = norm(filtroAgenzia.value);
            grigliaAgenzia.querySelectorAll('.hotel-btn').forEach(b => { b.style.display = norm(b.dataset.h).includes(q) ? '' : 'none'; });
        });
        fetch('tariffe_agenzie.json', { cache: 'no-store' })
            .then(r => { if (!r.ok) throw new Error('assente'); return r.json(); })
            .then(d => {
                if (!d || !Array.isArray(d.agenzie) || !d.agenzie.length) return;
                datiAgenzie = d;
                d.agenzie.forEach(a => {
                    const b = document.createElement('button');
                    b.type = 'button'; b.className = 'hotel-btn'; b.textContent = a.nome; b.dataset.h = a.nome;
                    b.addEventListener('click', () => { agenziaScelta = a.nome; mostraAgenzia(true); });
                    grigliaAgenzia.appendChild(b);
                });
                selTariffe.hidden = false;
            })
            .catch(() => { /* senza il file delle agenzie restano solo gli hotel */ });
    }
    // ===== FINE TARIFFE AGENZIE =====

    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    function applicaVoce(per, alternative) {
        if (per === 'servizi') { comandoServizi(alternative); return; }
        if (per === 'filtroAgenzia') { agenziaDaVoce(alternative); return; }
        if (per === 'filtroMotoscafo') {
            comandoArgos(alternative);
        } else {
            const pulisci = t => norm(t).replace(/^(HOTEL|ALBERGO|PALAZZO DI) /, '');
            let scelto = alternative[0] || '';
            for (const a of alternative) {
                const q = pulisci(a);
                if (q && hotelList.some(h => norm(h).includes(q))) { scelto = a; break; }
            }
            filtroHotel.value = pulisci(scelto);
            filtroHotel.dispatchEvent(new Event('input'));
            const visibili = Array.from(grigliaHotel.querySelectorAll('.hotel-btn')).filter(b => b.style.display !== 'none');
            if (visibili.length === 1) visibili[0].click();
        }
    }
    // ===== MICROFONO: tasto grande, stato chiaro, "Ho capito", messaggi d'errore =====
    document.querySelectorAll('.mic').forEach(btn => {
        const box = btn.closest('.voce');
        const stato = box && box.querySelector('.voce-stato');
        const etichetta = btn.querySelector('.mic-t');
        const testoBase = etichetta ? etichetta.textContent : '';
        const messaggio = (testo, tipo) => {
            if (!stato) return;
            stato.textContent = testo; stato.className = 'voce-stato' + (tipo ? ' ' + tipo : ''); stato.hidden = !testo;
        };
        let memoria = null; try { memoria = localStorage; } catch (e) { /* ignorato */ }
        if (!SR) {
            btn.disabled = true;
            if (etichetta) etichetta.textContent = 'Voce non disponibile';
            messaggio('Questo browser non supporta la ricerca vocale. Prova con Chrome o Safari.', 'err');
            return;
        }
        let primaVolta = false; try { primaVolta = !memoria.getItem('vocePresentata'); } catch (e) { /* ignorato */ }
        if (primaVolta) messaggio('Novità: puoi cercare anche a voce. Se il telefono lo chiede, tocca «Consenti».', 'tip');
        const ERRORI = {
            'not-allowed': 'Il microfono non è autorizzato. Consentilo nelle impostazioni del browser e riprova.',
            'service-not-allowed': 'Il microfono non è autorizzato. Consentilo nelle impostazioni del browser e riprova.',
            'no-speech': 'Non ti ho sentito. Tocca e riprova.',
            'audio-capture': 'Non trovo il microfono del telefono.',
            'network': 'Per la ricerca vocale serve la connessione a internet.'
        };
        let attivo = null;
        btn.addEventListener('click', () => {
            if (attivo) { attivo.stop(); return; }              // secondo tocco: smette di ascoltare
            try { memoria.setItem('vocePresentata', '1'); } catch (e) { /* ignorato */ }
            const r = new SR(); attivo = r;
            let esito = 'niente';
            r.lang = 'it-IT'; r.interimResults = false; r.maxAlternatives = 4;
            r.onresult = e => {
                const alt = Array.from(e.results[0]).map(a => a.transcript);
                esito = 'ok';
                messaggio('Ho capito: «' + alt[0] + '»', 'ok');
                applicaVoce(btn.dataset.per, alt);
            };
            r.onerror = e => {
                esito = 'errore';
                if (e.error !== 'aborted') messaggio(ERRORI[e.error] || 'Non ho capito. Tocca e riprova.', 'err');
            };
            r.onend = () => {
                attivo = null;
                btn.classList.remove('ascolta');
                if (etichetta) etichetta.textContent = testoBase;
                if (esito === 'niente') messaggio('Non ti ho sentito. Tocca e riprova.', 'err');
            };
            try {
                r.start();
                btn.classList.add('ascolta');
                if (etichetta) etichetta.textContent = 'Ti ascolto… parla';
                messaggio('');
                if (navigator.vibrate) navigator.vibrate(30);
            } catch (e) { attivo = null; messaggio('Non riesco ad avviare il microfono. Riprova.', 'err'); }
        });
    });
    // ===== FINE MICROFONO =====
    window.__voce = { paroleANumero, candidatoMotoscafo, applicaVoce, parseData, comandoArgos, comandoServizi };   // solo per le prove

    const btnToggleArgos = document.getElementById('toggleArgos');
    const btnToggleSaluteApt = document.getElementById('toggleSaluteApt');
    const btnToggleTariffe = document.getElementById('toggleTariffe');

    const sezioneArgos = document.getElementById('sezioneArgos');
    const sezioneSaluteApt = document.getElementById('sezioneSaluteApt');
    const sezioneTariffe = document.getElementById('sezioneTariffe');

    const tabs = [[btnToggleArgos, sezioneArgos], [btnToggleSaluteApt, sezioneSaluteApt], [btnToggleTariffe, sezioneTariffe]];
    const barraData = document.getElementById('barraData');
    function apri(sezione) {
        tabs.forEach(([b, s]) => { s.style.display = s === sezione ? 'block' : 'none'; b.classList.toggle('aperto', s === sezione); });
        document.getElementById('datepick').style.display = sezione === sezioneTariffe ? 'none' : '';
        if (sezione === sezioneSaluteApt) { preparaSePossibile(dataServizio.value); mostraServizi(); }
        if (sezione === sezioneArgos) mostraArgos();
        try { window.scrollTo(0, 0); } catch (e) { /* ignorato */ }
    }
    tabs.forEach(([b, s]) => b.addEventListener('click', () => apri(s)));

    // data unica in alto, valida per ARGOS e per SALUTE/APT
    const dataGlobale = document.getElementById('dataGlobale');
    const dataEstesa = document.getElementById('dataEstesa');
    function aggiornaDataEstesa() {
        const v = dataGlobale.value;
        dataEstesa.textContent = (v ? formatDate(v) : 'Scegli la data');
        dataEstesa.classList.toggle('vuota', !v);
        try { aggiornaCampiApt(); } catch (e) { /* il blocco dei campi parte dopo */ }
    }
    function impostaData(iso) { dataGlobale.value = iso; dataInput.value = iso; dataServizio.value = iso; aggiornaDataEstesa(); }
    function dataCambiata() {
        aggiornaDataEstesa();
        dataInput.value = dataServizio.value = dataGlobale.value;
        dataInput.dispatchEvent(new Event('change'));
        dataServizio.dispatchEvent(new Event('change'));
    }
    dataGlobale.addEventListener('change', dataCambiata);
    dataGlobale.addEventListener('click', () => { try { if (dataGlobale.showPicker) dataGlobale.showPicker(); } catch (e) { /* ignorato */ } });

    // ===== TEMA CHIARO, DIMENSIONE DEL TESTO, INSTALLAZIONE =====
    const radice = document.documentElement, btnTema = document.getElementById('btnTema'), btnTesto = document.getElementById('btnTesto');
    const salva = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* ignorato */ } };
    const dimensione = () => parseInt(radice.style.fontSize) || 100;
    function aggiornaBarra() {
        btnTema.textContent = radice.classList.contains('chiaro') ? '🌙' : '☀️';
        btnTesto.textContent = dimensione() >= 135 ? 'A++' : dimensione() >= 118 ? 'A+' : 'A';
    }
    btnTema.addEventListener('click', () => {
        radice.classList.toggle('chiaro'); salva('tema', radice.classList.contains('chiaro') ? 'chiaro' : 'scuro'); aggiornaBarra();
    });
    btnTesto.addEventListener('click', () => {
        const n = dimensione() >= 135 ? 100 : dimensione() >= 118 ? 135 : 118;
        radice.style.fontSize = n + '%'; salva('testo', n); aggiornaBarra();
    });
    aggiornaBarra();

    // ===== INSTALLAZIONE: invito ben visibile + guida passo per passo =====
    let promptInstall = null;
    const btnInstalla = document.getElementById('btnInstalla');
    const invito = document.getElementById('invitoInstalla');
    const UA = navigator.userAgent;
    const ios = /iphone|ipad|ipod/i.test(UA) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const iosAltroBrowser = ios && /crios|fxios|edgios|opios/i.test(UA);
    const android = /android/i.test(UA);
    const safariDesktop = !ios && /safari/i.test(UA) && !/chrome|chromium|android|crios|fxios|edg/i.test(UA);
    let giaInstallata = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone;
    const inst = (() => { try { return localStorage; } catch (e) { return null; } })();

    function invitoRimandato() {
        try { return Number(inst.getItem('invitoNascostoFino') || 0) > Date.now(); } catch (e) { return false; }
    }
    function aggiornaInstalla() {
        const installabile = !giaInstallata && (!!promptInstall || ios || android || safariDesktop);
        const mostraInvito = installabile && !invitoRimandato();
        if (invito) invito.hidden = !mostraInvito;
        btnInstalla.hidden = !installabile || mostraInvito;
    }
    function mostraGuida() {
        const iconaCondividi = '<svg class="guida-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12M8 7l4-4 4 4M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"/></svg>';
        let passi, freccia = false;
        if (ios) {
            passi = [
                iosAltroBrowser ? 'Tocca il pulsante <b>Condividi</b> ' + iconaCondividi + ' nella barra degli indirizzi, in alto.'
                                : 'Tocca il pulsante <b>Condividi</b> ' + iconaCondividi + ' in basso, al centro dello schermo.',
                'Scorri la lista e tocca <b>Aggiungi alla schermata Home</b>.',
                'Tocca <b>Aggiungi</b> in alto a destra. Fatto!'
            ];
            freccia = !iosAltroBrowser;
        } else if (android) {
            passi = ['Tocca i <b>tre puntini</b> \u22EE in alto a destra.', 'Tocca <b>Installa app</b> (oppure <b>Aggiungi a schermata Home</b>).', 'Conferma con <b>Installa</b>. Fatto!'];
        } else {
            passi = ['Nel menu <b>File</b> di Safari scegli <b>Aggiungi al Dock</b>.', 'Conferma con <b>Aggiungi</b>. Fatto!'];
        }
        const m = document.createElement('div');
        m.className = 'guida';
        m.innerHTML = '<div class="guida-box"><h4>Metti l\'app sulla Home</h4><ol>' + passi.map(p => '<li><span>' + p + '</span></li>').join('') + '</ol>' +
            '<p>Troverai l\'icona <b>Motoscafi</b> insieme alle tue altre app.' + (ios ? ' Se non vedi la voce, apri questa pagina con <b>Safari</b>.' : '') + '</p>' +
            '<button type="button">Ho capito</button></div>' + (freccia ? '<div class="guida-freccia" aria-hidden="true">\u2193</div>' : '');
        m.addEventListener('click', e => { if (e.target === m || e.target.tagName === 'BUTTON') m.remove(); });
        document.body.appendChild(m);
    }
    async function avviaInstallazione() {
        if (promptInstall) {                       // Android/Chrome: finestra di installazione vera e propria
            promptInstall.prompt();
            try { await promptInstall.userChoice; } catch (e) { /* ignorato */ }
            promptInstall = null; aggiornaInstalla();
        } else mostraGuida();                      // iPhone e altri: la guida passo per passo
    }
    window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); promptInstall = e; aggiornaInstalla(); });
    window.addEventListener('appinstalled', () => { giaInstallata = true; aggiornaInstalla(); });
    btnInstalla.addEventListener('click', avviaInstallazione);
    const invitoSi = document.getElementById('invitoSi'), invitoNo = document.getElementById('invitoNo');
    if (invitoSi) invitoSi.addEventListener('click', avviaInstallazione);
    if (invitoNo) invitoNo.addEventListener('click', () => {
        try { inst.setItem('invitoNascostoFino', String(Date.now() + 7 * 24 * 3600 * 1000)); } catch (e) { /* ignorato */ }
        aggiornaInstalla();
    });
    const suggerimento = document.getElementById('suggerimentoHome');
    if (suggerimento) suggerimento.hidden = true;
    aggiornaInstalla();
    // ===== FINE INSTALLAZIONE =====
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { /* ignorato */ });

    apri(sezioneArgos);

    // ===== RIFINITURE TABELLE: conteggio, legenda, WhatsApp, scorrimento =====
    const LEGENDA = {
        SALUTE: [['verde', '08-20'], ['arancio', '08-18'], ['blu', '18-20'], ['viola', '18-24'], ['giallo', '08-24']],
        APT: [['verde', '07-18'], ['arancio', '07-24'], ['giallo', 'Extra / Excelsior']]
    };

    // ===== TABELLA COME IMMAGINE =====
    function disegnaTabella(w, nome, conteggio, Wmin) {
        const S = 2, PAD = 20, RH = 54, TOP = 100, BOT = 56, F = 'bold 24px Arial, Helvetica, sans-serif';
        const FT = 'bold 30px Arial, Helvetica, sans-serif';   // orario del gruppo APT
        const FP = 'bold 19px Arial, Helvetica, sans-serif';   // frase sotto l'orario
        const M = [];
        Array.from(w.querySelector('table').rows).forEach((tr, r) => {
            M[r] = M[r] || [];
            let c = 0;
            Array.from(tr.cells).forEach(cell => {
                while (M[r][c]) c++;
                const rs = cell.rowSpan || 1;
                for (let i = 0; i < rs; i++) { M[r + i] = M[r + i] || []; M[r + i][c] = i ? { sotto: true } : { cell, rs }; }
                c++;
            });
        });
        const nc = Math.max(...M.map(r => r.length));
        const cv = document.createElement('canvas'), g = cv.getContext('2d');
        // una cella puo' avere l'orario e, sotto, una frase (classe orario-frase)
        const parti = cell => {
            const f = cell.querySelector('.orario-frase');
            return f ? [cell.firstChild.textContent.trim(), f.textContent.trim()] : [cell.textContent.trim(), ''];
        };
        const fontCella = cell => cell.classList.contains('orario-unico') ? FT : F;
        const larghezza = cell => {
            const [t1, t2] = parti(cell);
            g.font = fontCella(cell); let w = g.measureText(t1).width;
            if (t2) { g.font = FP; w = Math.max(w, g.measureText(t2).width + 24); }
            return Math.ceil(w) + 44;
        };
        g.font = F;
        const wc = Array.from({ length: nc }, (_, c) => Math.max(90, ...M.map(r =>
            r[c] && r[c].cell ? larghezza(r[c].cell) : 0)));
        // altezza delle righe: quelle con la frase sotto l'orario si allargano se serve
        const RHs = M.map(() => RH);
        M.forEach((riga, r) => riga.forEach(e => {
            if (e && e.cell && e.cell.querySelector('.orario-frase')) {
                const tot = RHs.slice(r, r + e.rs).reduce((a, b) => a + b, 0);
                if (tot < 94) { const add = (94 - tot) / e.rs; for (let i = 0; i < e.rs; i++) RHs[r + i] += add; }
            }
        }));
        const ry = []; let acc = TOP;
        RHs.forEach((h, r) => { ry[r] = acc; acc += h; });
        const TOTH = acc - TOP;
        const W = Math.max(Wmin || 420, wc.reduce((a, b) => a + b, 0) + PAD * 2), H = TOP + TOTH + BOT;
        const x0 = (W - wc.reduce((a, b) => a + b, 0)) / 2;
        cv.width = W * S; cv.height = H * S; g.scale(S, S);
        g.fillStyle = '#121212'; g.fillRect(0, 0, W, H);
        g.fillStyle = '#0b2a4a'; g.fillRect(0, 0, W, 88);
        g.fillStyle = '#ffd700'; g.fillRect(0, 88, W, 6);
        g.textAlign = 'center'; g.textBaseline = 'middle';
        g.font = 'bold 30px Arial, Helvetica, sans-serif'; g.fillText(nome, W / 2, 32);
        g.fillStyle = '#ffffff'; g.font = 'bold 22px Arial, Helvetica, sans-serif';
        g.fillText(w.querySelector('.data-title').textContent, W / 2, 66);
        M.forEach((riga, r) => {
            let x = x0;
            riga.forEach((e, c) => {
                if (e && e.cell) {
                    const cs = getComputedStyle(e.cell), y = ry[r], h = RHs.slice(r, r + e.rs).reduce((a, b) => a + b, 0);
                    let bg = cs.backgroundColor;
                    if (!bg || bg === 'transparent' || /rgba\(0, 0, 0, 0\)/.test(bg)) bg = '#1e1e1e';
                    g.fillStyle = bg; g.fillRect(x, y, wc[c], h);
                    g.strokeStyle = '#333'; g.lineWidth = 1; g.strokeRect(x, y, wc[c], h);
                    g.font = fontCella(e.cell); g.textAlign = 'center';
                    const chip = e.cell.querySelector('.chip-nota'), [t, frase] = parti(e.cell);
                    if (frase) {
                        const cx = x + wc[c] / 2, cy = y + h / 2;
                        g.fillStyle = cs.color || '#ffffff';
                        g.fillText(t, cx, cy - 19);
                        g.font = FP;
                        const pw = g.measureText(frase).width + 24;
                        g.fillStyle = 'rgba(0,0,0,0.5)';
                        if (g.roundRect) { g.beginPath(); g.roundRect(cx - pw / 2, cy + 4, pw, 30, 8); g.fill(); }
                        else g.fillRect(cx - pw / 2, cy + 4, pw, 30);
                        g.fillStyle = '#ffffff'; g.fillText(frase, cx, cy + 19);
                    } else if (chip && t) {
                        const tw = g.measureText(t).width + 24, cx = x + wc[c] / 2;
                        g.fillStyle = '#ffd700'; g.fillRect(cx - tw / 2, y + h / 2 - 17, tw, 34);
                        g.fillStyle = '#000000'; g.fillText(t, cx, y + h / 2 + 1);
                    } else {
                        g.fillStyle = cs.color || '#ffffff'; g.fillText(t, x + wc[c] / 2, y + h / 2 + 1);
                    }
                }
                x += wc[c];
            });
        });
        g.fillStyle = '#ffd700'; g.font = 'bold 20px Arial, Helvetica, sans-serif'; g.textAlign = 'center';
        g.fillText(conteggio || '', W / 2, TOP + TOTH + 20);
        g.fillStyle = '#888888'; g.font = '14px Arial, Helvetica, sans-serif';
        g.fillText('CONSORZIO MOTOSCAFI', W / 2, H - 14);
        return cv;
    }

    function rifinisci(w, servizio, scroll) {
        const righe = Array.from(w.querySelectorAll('tbody tr'));
        const intest = Array.from(w.querySelectorAll('thead th')).map(t => t.textContent);
        let ultimo = '';
        const linee = righe.map(tr => {
            const c = Array.from(tr.cells).map(x => (x.querySelector('.orario-frase') ? x.firstChild.textContent : x.textContent).trim());
            if (c.length < intest.length) c.splice(1, 0, ultimo); else ultimo = c[1];
            return c.filter(Boolean).join(' · ');
        });
        const nome = servizio ? 'TABELLA ' + servizio : 'TURNI ARGOS';
        const testo = '*' + nome + '*\n' + w.querySelector('.data-title').textContent + '\n' + linee.join('\n');

        let html = '';
        if (intest[1] === 'Orario') html += `<div class="conteggio">${righe.length} barche in servizio</div>`;
        if (LEGENDA[servizio] && intest[1] === 'Orario') {
            html += '<div class="legenda">' + LEGENDA[servizio]
                .map(([c, t]) => `<span class="chip ${c}">${t}</span>`).join('') + '</div>';
        }
        const info = document.createElement('div');
        info.innerHTML = html;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-condividi';
        btn.textContent = 'Condividi tabella (immagine)';
        // la tabella viene disegnata come immagine, cosi' com'e' nella pagina
        let pronto = null;
        try {
            const cv = disegnaTabella(w, nome, intest[1] === 'Orario' ? righe.length + ' barche in servizio' : '');
            pronto = new Promise(res => cv.toBlob(res, 'image/png'));
        } catch (e) { pronto = null; }
        btn.addEventListener('click', async () => {
            const blob = pronto ? await pronto : null;
            if (!blob) { window.open('https://wa.me/?text=' + encodeURIComponent(testo), '_blank'); return; }
            condividiBlob(blob, nome + ' ' + w.querySelector('.data-title').textContent, nome);
        });
        w.append(info, btn);
        if (scroll) w.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    [outputServizio, outputMotoscafo].forEach(out => {
        new MutationObserver(() => {
            out.querySelectorAll('.table-wrapper:not([data-ok])').forEach(w => {
                w.dataset.ok = '1';
                rifinisci(w, w.dataset.servizio || '', out.querySelector('.table-wrapper') === w);
            });
        }).observe(out, { childList: true, subtree: true });
    });

    // ===== CONDIVISIONE (menu del telefono, oppure download sul computer) =====
    async function condividiBlob(blob, nomeFile, titolo) {
        const nf = nomeFile.toLowerCase().replace(/[^a-z0-9]+/g, '_') + '.png';
        const file = new File([blob], nf, { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
            try { await navigator.share({ files: [file], title: titolo }); } catch (e) { /* annullato */ }
        } else {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob); a.download = nf; a.click();
        }
    }

    // ===== UNA SOLA IMMAGINE CON APT + SALUTE =====
    const btnEntrambe = document.getElementById('condividiEntrambe');
    // il pulsante per condividere compare solo quando c'e' una tabella da mandare
    btnEntrambe.style.display = 'none';
    new MutationObserver(() => { btnEntrambe.style.display = outputServizio.querySelector('.table-wrapper') ? '' : 'none'; })
        .observe(outputServizio, { childList: true, subtree: true });
    const pronte = {};
    async function preparaEntrambe(data) {
        const box = document.createElement('div');
        box.style.cssText = 'position:fixed;left:-10000px;top:0;width:700px';
        document.body.appendChild(box);
        try {
            const wr = [];
            for (const s of ['APT', 'SALUTE']) {
                const t = document.createElement('div');
                box.appendChild(t);
                await renderServizio(s, data, t);
                const w = t.querySelector('.table-wrapper');
                if (w) wr.push([w, s]);
            }
            if (!wr.length) return null;
            const disegna = Wmin => wr.map(([w, s]) =>
                disegnaTabella(w, 'TABELLA ' + s, w.querySelectorAll('tbody tr').length + ' barche in servizio', Wmin));
            let canvases = disegna(0);
            const Wm = Math.max(...canvases.map(c => c.width / 2));
            canvases = disegna(Wm);                        // stessa larghezza per tutte e due
            const GAP = 24, W = canvases[0].width, H = canvases.reduce((a, c) => a + c.height, 0) + GAP * (canvases.length - 1);
            const cv = document.createElement('canvas');
            cv.width = W; cv.height = H;
            const g = cv.getContext('2d');
            g.fillStyle = '#121212'; g.fillRect(0, 0, W, H);
            let y = 0;
            canvases.forEach(c => { g.drawImage(c, 0, y); y += c.height + GAP; });
            return await new Promise(res => cv.toBlob(res, 'image/png'));
        } catch (e) { return null; } finally { box.remove(); }
    }
    function preparaSePossibile(data) { if (data && !pronte[data]) pronte[data] = preparaEntrambe(data); }
    dataServizio.addEventListener('change', () => {
        if (sezioneSaluteApt.style.display === 'block') preparaSePossibile(dataServizio.value);
        mostraServizi();
    });
    btnEntrambe.addEventListener('click', async () => {
        const data = dataServizio.value;
        if (!data) { outputServizio.textContent = 'Scegli prima la data (in alto).'; return; }
        if (!pronte[data]) pronte[data] = preparaEntrambe(data);
        const blob = await pronte[data];
        if (!blob) { outputServizio.innerHTML = "<p style='color:#ff6b6b;'>Nessun dato per questa data.</p>"; delete pronte[data]; return; }
        condividiBlob(blob, 'tabelle apt salute ' + formatDate(data), 'Tabelle APT e SALUTE');
    });

    // ===== CONTROLLO AGGIORNAMENTI =====
    const avvisoAggiornamento = document.getElementById('avvisoAggiornamento');
    const infoAggiornamento = document.getElementById('infoAggiornamento');

    async function applicaAggiornamento() {
        try { localStorage.setItem('tentativoAgg', avvisoAggiornamento.dataset.nuova || ''); } catch (e) { /* ignorato */ }
        avvisoAggiornamento.textContent = 'Aggiornamento in corso...';
        avvisoAggiornamento.style.display = 'block';
        try {
            // forza il telefono a scaricare di nuovo i file, ignorando quelli in memoria
            await Promise.all(['index.html', 'script.js', 'style.css', 'logo.svg', 'logo-scuro.svg']
                .map(f => fetch(f, { cache: 'reload' })));
        } catch (e) { /* si ricarica comunque */ }
        const url = new URL(window.location.href);
        url.searchParams.set('v', avvisoAggiornamento.dataset.nuova || Date.now());
        window.location.href = url.toString();
    }

    // auto = true: quando l'app viene aperta o riaperta, si aggiorna da sola (una volta sola per versione).
    // Se non puo' (o e' la seconda volta), compare il grande avviso fisso sopra la barra in basso.
    function controllaVersione(auto) {
        fetch('version.json?t=' + Date.now(), { cache: 'no-store' })
            .then(r => r.json())
            .then(v => {
                if (v.aggiornato && infoAggiornamento) {
                    infoAggiornamento.textContent = 'Dati aggiornati al ' + v.aggiornato;
                }
                const nuova = String(v.versione);
                if (!VERSIONE_PAGINA) {      // primo avvio: prende per buona la versione del sito
                    try { localStorage.setItem('vAsset', nuova); } catch (e) { /* ignorato */ }
                    avvisoAggiornamento.style.display = 'none'; return;
                }
                if (nuova === VERSIONE_PAGINA) { avvisoAggiornamento.style.display = 'none'; return; }
                avvisoAggiornamento.dataset.nuova = nuova;
                let possoAuto = false;
                try {
                    if (localStorage.getItem('autoAgg') !== nuova) { localStorage.setItem('autoAgg', nuova); possoAuto = true; }
                } catch (e) { /* senza memoria locale niente automatico: evita ricariche a ripetizione */ }
                if (auto && possoAuto) { applicaAggiornamento(); return; }
                let tentato = '';
                try { tentato = localStorage.getItem('tentativoAgg') || ''; } catch (e) { /* ignorato */ }
                avvisoAggiornamento.textContent = tentato === nuova
                    ? 'Aggiornamento non riuscito (app ' + VERSIONE_PAGINA + ', sito ' + nuova + '). Chiudi e riapri l\'app, poi tocca qui.'
                    : '\u21BB Nuova versione disponibile \u2013 TOCCA QUI PER AGGIORNARE (' + VERSIONE_PAGINA + ' \u2192 ' + nuova + ')';
                avvisoAggiornamento.style.display = 'block';
            })
            .catch(() => { /* offline: nessun avviso */ });
    }

    avvisoAggiornamento.addEventListener('click', applicaAggiornamento);

    controllaVersione(true);
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') controllaVersione(true);
    });
    window.addEventListener('pageshow', e => { if (e.persisted) controllaVersione(true); });
    window.addEventListener('online', () => controllaVersione(false));
    setInterval(() => { if (document.visibilityState === 'visible') controllaVersione(false); }, 10 * 60 * 1000);


    // ===== CAMPI APT (EXCELSIOR / NOTTE) =====
    // I campi si decidono nel file campi.txt (una riga per campo: "NOME: SI o NO, quante barche, prime o ultime").
    // Le barche sono quelle del gruppo APT 07-18 (esclusi EXTRA APT) della data scelta, nell'ordine del foglio.
    const CAMPI_APT_PREDEFINITI = 'NOTTE: SI, 1 barca, ultime';   // se campi.txt non c'e'
    const contCampiApt = document.getElementById('campiApt');
    const elDataCampi = document.getElementById('dataCampi');
    let tokenCampiApt = 0;

    function leggiCampiApt(testo) {
        const out = [];
        String(testo).split(/\r?\n/).forEach(riga => {
            riga = riga.trim();
            if (!riga || riga[0] === '#') return;
            const i = riga.indexOf(':');
            if (i < 1) return;
            const parti = riga.slice(i + 1).split(',').map(p => p.trim());
            if (!/^(s[iì]?|on|attivo)$/i.test(parti[0] || '')) return;       // NO = campo nascosto
            const m = /\d+/.exec(parti[1] || '');
            out.push({
                nome: riga.slice(0, i).trim(),
                n: Math.max(1, m ? parseInt(m[0], 10) : 1),
                da: /ultim/i.test(parti[2] || '') ? 'fine' : 'inizio'
            });
        });
        return out;
    }

    async function aggiornaCampiApt() {
        if (!contCampiApt) return;
        const id = ++tokenCampiApt;
        let testoCampi = CAMPI_APT_PREDEFINITI;
        try {
            const r = await fetch('campi.txt?t=' + Date.now(), { cache: 'no-store' });
            if (r.ok) testoCampi = await r.text();
        } catch (e) { /* si usa quello predefinito */ }
        const campi = leggiCampiApt(testoCampi);
        if (id !== tokenCampiApt) return;
        const data = dataGlobale.value || isoData(new Date());
        const [yy, mm, dd] = data.split('-').map(Number);
        const giorno = new Date(yy, mm - 1, dd).toLocaleDateString('it-IT', { weekday: 'long' });
        if (elDataCampi) {
            elDataCampi.hidden = !campi.length;
            elDataCampi.textContent = new Date(+data.slice(0, 4), +data.slice(5, 7) - 1, +data.slice(8, 10)).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
        }
        if (!campi.length) { contCampiApt.innerHTML = ''; return; }
        let righe = null;
        try { righe = await (await fetch('salute_apt.json', { cache: 'no-store' })).json(); } catch (e) { righe = null; }
        if (id !== tokenCampiApt) return;
        const barche = Array.isArray(righe) ? righe
            .filter(r => r.data === data && r.servizio === 'APT' && Number(r.inizio) === 7 && Number(r.fine) === 18 && String(r.num || '').trim() !== '')
            .map(r => String(r.num).trim()) : [];
        contCampiApt.innerHTML = '<div class="campi-apt-lista">' + campi.map(c => {
            const scelte = !Array.isArray(righe) ? null : (c.da === 'inizio' ? barche.slice(0, c.n) : barche.slice(-c.n));
            return '<div class="campo-apt"><div class="campo-apt-testa"><span class="campo-apt-nome">' + esc(c.nome) + '</span></div>'
                + (scelte === null ? '<div class="campo-apt-vuoto">non disponibile</div>'
                    : scelte.length ? '<div class="campo-apt-barche">' + scelte.map(b => '<span class="campo-apt-barca">' + esc(b) + '</span>').join('') + '</div>'
                        : '<div class="campo-apt-vuoto">nessun dato</div>')
                + '</div>';
        }).join('') + '</div>';
    }
    aggiornaCampiApt();
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') aggiornaCampiApt(); });

    // ===== MAREA A VENEZIA (dati aperti del Comune di Venezia, Centro Maree) =====
    // Dati grezzi non validati, ogni 5 minuti, in ora solare (UTC+1). Valore in metri sullo zero di Punta Salute.
    // L'ultima misurazione ricevuta viene salvata sul telefono: se il Comune non risponde si continua a mostrare quella.
    const URL_MAREA = 'https://cool-block-marea-venezia12f2.centralinocmv.workers.dev/';
    const ID_STAZIONE_MAREA = '1025';              // Punta Salute Canal Grande (valore ufficiale)
    const MAREA_VECCHIA = 30 * 60 * 1000;          // oltre 30 minuti: avviso "ultimo dato"
    const MAREA_TROPPO_VECCHIA = 3 * 60 * 60 * 1000; // oltre 3 ore: non si mostra piu' come livello attuale
    const boxMarea = document.getElementById('marea');
    let ultimaMarea = null;
    try {
        const s = JSON.parse(localStorage.getItem('ultimaMarea') || 'null');
        if (s && isFinite(s.cm) && isFinite(s.ts)) ultimaMarea = { cm: s.cm, ts: s.ts };
    } catch (e) { /* ignorato */ }

    function salvaMarea(r) {
        try { localStorage.setItem('ultimaMarea', JSON.stringify(r)); } catch (e) { /* ignorato */ }
    }

    function livelloMarea(cm) {
        if (cm >= 140) return ['e', 'Alta marea eccezionale'];
        if (cm >= 110) return ['a', 'Alta marea'];
        if (cm >= 80) return ['s', 'Marea sostenuta'];
        return ['n', 'Marea normale'];
    }

    function mostraMarea(r) {
        const v = document.getElementById('mareaValore');
        const st = document.getElementById('mareaStato');
        const o = document.getElementById('mareaOra');
        boxMarea.hidden = false;
        boxMarea.style.opacity = '';
        o.className = '';
        if (!r) {
            boxMarea.dataset.liv = 'x';
            v.textContent = 'non disponibile';
            st.textContent = 'Dato del Comune non disponibile al momento';
            o.textContent = '';
            return;
        }
        const segno = r.cm > 0 ? '+' : '';
        const eta = Date.now() - r.ts;
        const dataOra = new Date(r.ts).toLocaleString('it-IT',
            { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' });
        if (eta > MAREA_TROPPO_VECCHIA) {
            boxMarea.dataset.liv = 'x';
            v.textContent = 'non disponibile';
            st.textContent = 'Ultimo dato: ' + segno + r.cm + ' cm (' + dataOra + ')';
            o.textContent = '⚠ dato del Comune non aggiornato';
            o.className = 'vecchio';
            return;
        }
        const liv = livelloMarea(r.cm);
        boxMarea.dataset.liv = liv[0];
        v.textContent = segno + r.cm + ' cm';
        const pt = document.getElementById('mareaPunto');   // indicatore sulla scala da -100 a +150 cm
        if (pt) pt.style.left = Math.max(0, Math.min(100, (r.cm + 100) / 250 * 100)) + '%';
        st.textContent = liv[1];
        if (eta > MAREA_VECCHIA) {
            boxMarea.style.opacity = '0.75';
            o.textContent = '⚠ ultimo dato: ' + dataOra;
            o.className = 'vecchio';
        } else {
            const ora = new Date(r.ts).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Rome' });
            const min = Math.max(0, Math.floor(eta / 60000));
            o.textContent = 'ore ' + ora + (min >= 1 ? ' · ' + min + ' min fa' : '');
        }
    }

    function leggiMarea(lista) {
        const elenco = Array.isArray(lista) ? lista : [];
        const s = elenco.find(x => String(x.ID_stazione) === ID_STAZIONE_MAREA)
            || elenco.find(x => /Punta Salute Canal Grande/i.test(x.stazione || ''));
        if (!s) throw new Error('stazione non trovata');
        const num = parseFloat(String(s.valore).replace(',', '.'));
        if (isNaN(num) || num <= -99) throw new Error('valore non valido');
        const cm = Math.round(/cm/i.test(String(s.valore)) ? num : num * 100);
        const m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/.exec(String(s.data));
        if (!m) throw new Error('data non valida');
        // la data e' in ora solare (UTC+1) tutto l'anno
        const ts = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] - 1, +m[5]);
        return { cm: cm, ts: ts };
    }

    function caricaMarea() {
        if (!boxMarea) return;
        fetch(URL_MAREA + '?t=' + Date.now(), { cache: 'no-store' })
            .then(r => { if (!r.ok) throw new Error('errore ' + r.status); return r.json(); })
            .then(lista => {
                const nuova = leggiMarea(lista);
                // non sostituire una misura piu' recente con una piu' vecchia
                if (!ultimaMarea || nuova.ts >= ultimaMarea.ts) { ultimaMarea = nuova; salvaMarea(nuova); }
                mostraMarea(ultimaMarea);
            })
            .catch(e => { console.warn('Marea non caricata:', e); mostraMarea(ultimaMarea); });
    }

    if (boxMarea && ultimaMarea) mostraMarea(ultimaMarea);   // subito l'ultimo valore salvato, poi si aggiorna
    caricaMarea();
    setInterval(() => { if (document.visibilityState === 'visible') caricaMarea(); }, 5 * 60 * 1000);
    setInterval(() => { if (boxMarea && ultimaMarea) mostraMarea(ultimaMarea); }, 60 * 1000);   // aggiorna i "minuti fa"
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') caricaMarea();
    });

});
