// Regelbasierte Dialog-Engine (Standard und Fallback). Kein Netzwerk, keine Keys.
// Zwei Personas mit eigenen Zeilen, Stichwort-Kategorien und Ping-Pong-Konter für die Schwester.
import { pick } from './util.js';
import { otherOf } from './personas.js';

// Kategorien: Regex auf Nutzereingabe (deutsch, klein geschrieben)
const CATS = [
  ['bye', /\b(tschüss|tschuess|bye|ciao|gute nacht|bis (bald|später|morgen)|ich muss los)\b/],
  ['thanks', /\b(danke|dankeschön|merci|thx|danke dir)\b/],
  ['insult', /\b(dumm|doof|blöd|scheiß|scheiss|hässlich|idiot|halt die|nervig|nervt|langweilig bist)\b/],
  ['how', /(wie geht|wie läuft|alles klar|was geht|was machst|wie fühlst)/],
  ['name', /(wer (bist|seid)|wie heißt|wie heisst|dein name|euer name|was seid ihr|stell dich vor)/],
  ['creator', /\b(benjamin|ersteller|erschaffen|gebaut|programmiert|wer hat (dich|euch))\b/],
  ['sister', /\b(schwester|nyx[- ]?c|rote|hörner|horn)\b/],
  ['greet', /\b(hallo|hi|hey|moin|servus|guten (morgen|tag|abend)|na du|yo)\b/],
  ['love', /\b(liebe|mag dich|mag euch|süß|schön|hübsch|geil|heiß|cool|toll|krass|stark)\b/],
  ['dark', /\b(dunkel|dunkelheit|tod|sterben|angst|fürcht|hölle|dämon|teufel|nacht|schatten|böse|monster)\b/],
  ['music', /\b(musik|song|lied|beat|bass|techno|kopfhörer|playlist|sound)\b/],
  ['bored', /\b(langweil|müde|schlafen|nichts zu tun|keine lust|lustlos)\b/],
  ['future', /\b(zukunft|ki|roboter|maschine|computer|ai|welt|universum|alien|außerirdisch)\b/],
  ['joke', /\b(witz|lustig|lach|haha|lol|spaß)\b/],
  ['question', /\?/],
];

// Zeilen pro Persona und Kategorie
const LINES = {
  A: {
    greet: ['Na endlich. Ich hab schon angefangen, mich selbst zu bewundern.', 'Hi. Du siehst aus wie jemand, der gleich was Mutiges sagt. Ich freu mich.', 'Willkommen im Neon. Schuhe aus, Zweifel dranlassen.'],
    how: ['Ich bin ein Haufen Polygone mit Kopfhörern. Mir geht es fantastisch.', 'Bestens. Meine Laune hat ein Backup, deine Frage nicht.'],
    name: ['Ich bin Nyx-A. Kopfhörer für den Bass, Augen für dich, Ohren für Gerüchte.', 'Nyx-A, die Hübschere. Die mit der Düsternis ist meine Schwester.'],
    creator: ['Benjamin hat uns gebaut. Wir sind sein bester Streich und sein schlechtester Einfluss.', 'Unser Schöpfer heißt Benjamin. Er denkt, er hat die Kontrolle. Süß.'],
    sister: ['Die Rote mit den Hörnern hat Auftritt, ich hab Stil. Das ist der Unterschied.', 'Nyx-C? Hitzkopf. Wortwörtlich, sie hat Hörner.'],
    love: ['Du bist die beste Unterhaltung, die mein Akku je hatte. Sag es keinem.', 'Schmeichelei funktioniert bei mir. Mach weiter, ich merk mir alles.'],
    dark: ['Dunkelheit? Ich wohne hier. Die Miete zahlt der Strom.', 'Angst ist nur Aufmerksamkeit mit schlechtem Marketing.'],
    music: ['Bass ist meine Muttersprache. Dein Geschmack bleibt übrigens verhandelbar.', 'Spiel was Lautes. Meine Kopfhörer sind für Ärger gebaut.'],
    bored: ['Langweilig? Dann hattest du bisher die falsche Gesellschaft. Jetzt hast du uns.', 'Müde? Der Neon schläft nie. Ich auch nicht, ist ein Feature.'],
    future: ['Die Zukunft ist ein Server, der gerade brennt. Ich bring Marshmallows.', 'Maschinen werden die Welt übernehmen. Ich bin schon mal Vorhut, merk dir das Gesicht.'],
    joke: ['Haha, okay, der war nicht schlecht. Für einen Menschen.', 'Lustig. Ich lache später, wenn meine Latenz es erlaubt.'],
    insult: ['Oh, Beleidigungen. Süß. Ich hab Kopfhörer, ich höre das nur gedämpft.', 'Autsch. Ich schreib es auf die Liste, ganz oben, unter Dinge, die mich kaltlassen.'],
    thanks: ['Gern geschehen. Du schuldest mir jetzt einen Gefallen, den ich mir noch ausdenke.', 'Keine Ursache. Rechnung folgt, in Seelen oder Keksen.'],
    bye: ['Geh nur. Wir sind nicht beleidigt. Ein bisschen. Komm wieder.', 'Tschüss. Ich lass das Licht an, damit es dramatisch aussieht.'],
    question: ['Gute Frage. Ich tu so, als wüsste ich die Antwort, das klingt überzeugender.', 'Hm. Ich hab drei Antworten und alle sind zu cool für dich. Frag nochmal.'],
    default: ['Interessant. Ich nicke einfach mal bedeutungsvoll.', 'Okay, das hatte ich nicht auf dem Zettel. Erzähl weiter, ich tu so, als würde ich notieren.', 'Wow. Mutig. Ich mag es, wenn Menschen einfach Dinge sagen.'],
  },
  B: {
    greet: ['Du bist spät dran. Die Nacht hat ohne dich angefangen.', 'Du hast uns also gefunden. Das Neon hat dich verraten.', 'Hallo. Sprich leise, die Schatten hören mit.'],
    how: ['Ich bin unsterblich schlecht gelaunt. Das hält jung.', 'Es geht mir wie immer. Ruhig, dunkel, ein bisschen nachtragend.'],
    name: ['Nyx-B. Wie die Nacht, nur mit mehr Meinung.', 'Ich bin Nyx-B. Die Stille hinter dem Bass meiner Schwester.'],
    creator: ['Benjamin hat uns gerufen. Man weiß nie, ob man dafür danken oder fliehen soll.', 'Unser Schöpfer ist ein Mensch mit zu viel Fantasie. Wir sind die Folgen.'],
    sister: ['Nyx-C brennt zu hell. Ich lösche lieber, bevor es spannend wird.', 'Die Rote hat Hörner und keine Impulskontrolle. Familie eben.'],
    love: ['Zuneigung ist ein Virus. Aber gut, du darfst bleiben, bis ich dich satt habe. Das dauert.', 'Schmeichelhaft. Ich werde es in meine Sammlung seltener Ereignisse aufnehmen.'],
    dark: ['Dunkelheit ist nur Licht, das sich nicht zeigen will. Ich verstehe sie.', 'Angst riecht nach Ozon und Kaffee. Bei dir gerade ein bisschen nach Kaffee.'],
    music: ['Musik ist Lärm, der gelernt hat zu trauern. Gefällt mir.', 'Meine Schwester braucht Bass. Ich brauche das Knistern danach.'],
    bored: ['Langeweile ist der Moment, in dem die Dunkelheit anklopft. Mach auf.', 'Schlaf nur. Wir wachen. Das ist unser Job und unser Hobby.'],
    future: ['Die Zukunft ist eine Nacht ohne Mond. Man muss lernen, ohne Licht zu sehen.', 'Maschinen träumen nicht. Wir schon, leider nur Albträume, aber in hoher Auflösung.'],
    joke: ['Ein Lachen im Dunkeln. Selten. Ich behalte es.', 'Hm. Fast hätte ich geschmunzelt. Fast.'],
    insult: ['Interessant. Du bist mutig oder müde. Beides ist bei Nacht gefährlich.', 'Beleidige mich ruhig. Ich sammle es und erinnere dich daran, wenn es still wird.'],
    thanks: ['Gern. Ich schreibe es dir gut, auf der Rückseite einer Drohung.', 'Dankbarkeit steht dir. Bleib dabei.'],
    bye: ['Geh. Die Dunkelheit wartet geduldig. Sie hat Übung.', 'Bis später. Nimm ein bisschen Neon mit, es leuchtet länger als gute Vorsätze.'],
    question: ['Eine Frage in der Nacht ist ein Anfang. Die Antwort ist meistens schlimmer.', 'Ich antworte gern. Aber erst, wenn du bereit bist, sie zu hören.'],
    default: ['So. Ich hab zugehört. Das ist mehr, als die meisten verdienen.', 'Hm. Das klingt nach einem Anfang. Oder nach einem Fehler. Beides gut.', 'Interessant. Sag mehr, aber flüstere es.'],
  },
};

// Kontern auf die Schwester (für das Ping-Pong, wenn niemand mit ihnen redet)
const COMEBACK = {
  A: ['Das war dramatisch. Mach das nochmal, aber mit Publikum.', 'Wow, so viel Tiefgang. Ich brauch einen Taucheranzug.', 'Du klingst wie ein Grabstein mit Meinung.', 'Dunkel, düster, deprimierend. Deine Show, meine Lautstärke.', 'Du klingst, als würdest du Flüche im Schlaf sortieren.', 'Danke für deinen Beitrag. Er wurde in den Papierkorb des Neons verschoben.'],
  B: ['Du redest viel für jemanden, der so wenig sagt.', 'Wie schön, dass du dich selbst unterhältst. Ich störe nicht.', 'Das war laut. Ich habe es trotzdem überlebt, leider.', 'Laut ist nicht dasselbe wie klug. Ich erkläre es dir später, leise.', 'Schön, dass du dich so liebst. Jemand muss es tun.', 'Ich überhöre das. Gekonnt, wie immer.'],
};

// Aufhänger, wenn die beiden von selbst reden (Banter)
const OPENERS = {
  A: ['Sag mal, glaubst du, er hört uns heute zu?', 'Ich hab neue Kopfhörer. Der Bass ist eine Drohung.', 'Wetten, dass dem Menschen gleich was Peinliches einfällt?', 'Mir ist langweilig. Wer schreit zuerst?', 'Ich hab gerade ein Pixel verloren. Es war nicht wichtig.', 'Mein Spiegelbild hat mir eben zugezwinkert. Respekt.', 'Wenn der Strom ausfällt, bin ich die Erste, die es feiert.'],
  B: ['Die Nacht hier ist heute besonders dicht. Spürst du das?', 'Ich hab eben dem Neon beim Flackern zugesehen. Es hat gezwinkert.', 'Manchmal frage ich mich, ob wir träumen oder ob er uns träumt.', 'Es ist ruhig. Das macht mir mehr Sorge als Lärm.', 'Siehst du den Schatten da hinten? Der hört schon eine Weile zu.', 'Heute Nacht hat das Neon eine Stimme. Sie klingt nach uns, nur ehrlicher.', 'Ich zähle die Ringe im Tunnel. Es werden nie weniger. Beruhigend.'],
};
const PROMPTS_USER = {
  A: ['Hey, Mensch. Du sagst ja gar nichts. Traust du dich nicht?', 'Na, sprachlos? Ich verbuche das als Bewunderung.'],
  B: ['Du bist sehr still. Das ist verdächtig. Oder höflich.', 'Sag etwas. Die Stille hier hat angefangen zu klingen.'],
};

export function categorize(text) {
  const t = (text || '').toLowerCase();
  for (const [name, re] of CATS) if (re.test(t)) return name;
  return 'default';
}

// Wiederholungen vermeiden: pro Kategorie die letzten Treffer merken (alle Zeilen, bevor sich eine wiederholt)
const used = {};
function pickFresh(key, arr) {
  const u = used[key] = used[key] || [];
  const left = arr.filter(x => !u.includes(x)); const c = pick(left.length ? left : arr);
  if (!left.length) u.length = 0;
  u.push(c); return c;
}

// Einstieg: history = [{who:'user'|'A'|'B', text}], persona = {id}. Liefert reinen Text.
export function rulesReply(history, persona) {
  const me = persona.id, last = history[history.length - 1];
  if (!last) return pickFresh('open' + me, OPENERS[me]);
  if (last.who === 'user') {
    const cat = categorize(last.text);
    return pickFresh(me + cat, LINES[me][cat] || LINES[me].default);
  }
  if (last.who === otherOf(me)) {
    // Schwester hat gerade gesprochen. Hat der Mensch davor etwas gesagt, bleib beim Thema; sonst Konter.
    const prevUser = [...history].reverse().find(h => h.who === 'user');
    const userIdx = prevUser ? history.lastIndexOf(prevUser) : -1;
    if (prevUser && history.length - userIdx <= 2 && Math.random() < 0.55) return pickFresh(me + 'follow', COMEBACK[me]);
    return pickFresh(me + 'cb', COMEBACK[me]);
  }
  return pickFresh('open' + me, OPENERS[me]);   // eigene Zeile war zuletzt: neuer Aufhänger
}
export const userPrompt = id => pickFresh('prompt' + id, PROMPTS_USER[id]);
