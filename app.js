/* ============================================================
   MAN Huzaifa Website - app.js
   V12.0 MASTER AI SYSTEM (Integrated System Prompt)
   ============================================================ */

const state = {
  scriptText: '',
  sceneCount: 0,
  promptCount: 10,
  selectedStyles: [],
  selectedMoods: [],
  selectedCameras: [],
  selectedRatio: '16:9',
  generatedPrompts: [],
  favorites: JSON.parse(localStorage.getItem('mna_favorites') || '[]'),
  isListening: false,
  chatLang: 'en-US'
};

const $ = id => document.getElementById(id);

const STYLES = ['3D Cartoon','Cinematic','Hyper-realistic','Watercolor','Comic Book','Cyberpunk','Anime','Minimalist','Vintage Film','Pixar Style'];
const MOODS = ['Epic','Dark & Gritty','Ethereal','Joyful','Melancholic','Tense','Mysterious','Hopeful','Serene','Ominous'];
const CAMERA_SHOTS = ['Close-up','Wide Shot','Bird\'s Eye View','Low Angle','Extreme Close-up','Drone Shot','POV Shot','Handheld'];
const RATIOS = ['16:9 (Video)', '9:16 (Shorts)', '1:1 (Insta)', '21:9 (Movie)'];

// ── Voice API Setup ───────────────────────────────────────────
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
const recognition = Recognition ? new Recognition() : null;
if(recognition) {
  recognition.continuous = false; // Stop listening when the user stops speaking
  recognition.interimResults = false;
}

document.addEventListener('DOMContentLoaded', () => {
  initCanvas();
  if ($('chips-style')) {
    buildChips('chips-style', STYLES, 'selectedStyles');
    buildChips('chips-mood', MOODS, 'selectedMoods');
    buildChips('chips-camera', CAMERA_SHOTS, 'selectedCameras');
    buildChips('chips-ratio', RATIOS, 'selectedRatio', true);
    bindEvents();
    updateFavCount();
  }
});

function initCanvas() {
  const canvas = $('bg-canvas'); if (!canvas) return;
  const ctx = canvas.getContext('2d');
  let W, H, pts = [];
  function resize() { W = canvas.width = window.innerWidth; H = canvas.height = window.innerHeight; }
  function mkPt() { return { x: Math.random()*W, y: Math.random()*H, r: Math.random()*1.2+.2, vx: (Math.random()-.5)*.06, vy: (Math.random()-.5)*.06, a: Math.random()*.3+.05 }; }
  function init() { resize(); pts = Array.from({length:50}, mkPt); }
  function draw() {
    ctx.clearRect(0,0,W,H);
    pts.forEach(p => {
      p.x+=p.vx; p.y+=p.vy;
      if(p.x<0)p.x=W; if(p.x>W)p.x=0; if(p.y<0)p.y=H; if(p.y>H)p.y=0;
      ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,Math.PI*2);
      ctx.fillStyle=`rgba(168,85,247,${p.a})`; ctx.fill();
    });
    requestAnimationFrame(draw);
  }
  init(); draw(); window.addEventListener('resize', init);
}

function buildChips(containerId, items, stateKey, singleSelect = false) {
  const el = $(containerId); if (!el) return;
  items.forEach(label => {
    const chip = document.createElement('button');
    chip.className = 'chip'; chip.textContent = label;
    if(singleSelect && label.includes(state[stateKey])) chip.classList.add('selected');
    chip.addEventListener('click', () => {
      if (singleSelect) {
        el.querySelectorAll('.chip').forEach(c => c.classList.remove('selected'));
        chip.classList.add('selected');
        state[stateKey] = label.split(' ')[0];
      } else {
        const idx = state[stateKey].indexOf(label);
        if (idx > -1) { state[stateKey].splice(idx, 1); chip.classList.remove('selected'); }
        else { state[stateKey].push(label); chip.classList.add('selected'); }
      }
    });
    el.appendChild(chip);
  });
}

function bindEvents() {
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-panel').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      const target = `tab-${tab.dataset.tab}`;
      if($(target)) $(target).classList.add('active');
      
      const title = $('panel-title-text');
      const subtitle = $('panel-subtitle-text');
      if (tab.dataset.tab === 'text') { title.textContent = "Script Editor"; subtitle.textContent = "Type your story for unique scene generation."; }
      else if (tab.dataset.tab === 'upload') { title.textContent = "File Importer"; subtitle.textContent = "Extract cinematic shots from your text files."; }
      else { title.textContent = "MAN Master AI"; subtitle.textContent = "Infinite Knowledge System - Ask anything."; }
    });
  });

  if($('btn-analyse')) $('btn-analyse').onclick = analyseScript;
  if($('btn-generate')) $('btn-generate').onclick = generatePrompts;
  if($('btn-clear')) $('btn-clear').onclick = () => { $('script-textarea').value = ''; state.scriptText = ''; updateEstimation(); showToast("🗑 Cleared!"); };

  $('script-textarea').oninput = updateEstimation;
  $('lines-per-scene').onchange = updateEstimation;

  $('count-dec').onclick = () => { state.promptCount = Math.max(1, state.promptCount-1); $('prompt-count').value = state.promptCount; };
  $('count-inc').onclick = () => { state.promptCount = Math.min(200, state.promptCount+1); $('prompt-count').value = state.promptCount; };

  const refDrop = $('ref-drop'), refInput = $('ref-img-input');
  if(refDrop) refDrop.onclick = () => refInput.click();
  if(refInput) refInput.onchange = () => loadRefImage(refInput.files[0]);

  $('btn-copy-all').onclick = copyAll;
  $('btn-download').onclick = downloadTxt;
  $('btn-favorites').onclick = () => $('modal-overlay').classList.remove('hidden');
  $('modal-close').onclick = () => $('modal-overlay').classList.add('hidden');

  // Chat & Voice
  $('chat-lang').onchange = (e) => { state.chatLang = e.target.value; if(recognition) recognition.lang = state.chatLang; };
  $('btn-chat-send').onclick = handleChat;
  $('chat-input').onkeypress = e => { if(e.key === 'Enter') handleChat(); };
  $('btn-chat-mic').onclick = toggleMic;

  if(recognition) {
    recognition.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      $('chat-input').value = transcript;
      // We do NOT auto-send. We let the user finish speaking, then send.
      toggleMic();
      handleChat();
    };
    recognition.onend = () => {
      if(state.isListening) {
        const btn = $('btn-chat-mic');
        btn.classList.remove('listening');
        state.isListening = false;
      }
    };
  }
}

function toggleMic() {
  if(!recognition) { showToast("❌ Voice not supported."); return; }
  const btn = $('btn-chat-mic');
  
  if(!state.isListening) { 
    state.isListening = true;
    btn.classList.add('listening'); 
    recognition.start(); 
    showToast("🎤 Listening... Speak your complete sentence."); 
  } else { 
    state.isListening = false;
    btn.classList.remove('listening'); 
    recognition.stop(); 
  }
}

// ── V12.0 MASTER AI ENGINE (ChatGPT Simulation) ─────────────────────────────────
function handleChat() {
  const input = $('chat-input').value.trim();
  if(!input) return;
  addChatMessage(input, 'user');
  $('chat-input').value = '';
  
  setTimeout(() => {
    const lang = state.chatLang;
    let res = "";
    const low = input.toLowerCase();
    
    // Detailed Responses based on Master Prompt Domains
    if(low.includes('hello') || low.includes('hi') || low.includes('سلام') || low.includes('नमस्ते')) {
      res = lang === 'en-US' ? 
        "Welcome! I am the highly intelligent MAN AI Assistant. I possess comprehensive knowledge across Technology, Vehicles, World History, Science, and Creative Prompt Engineering. How can I provide detailed assistance to you today?" :
        "خوش آمدید! میں آپ کا انتہائی ذہین ماسٹر اے آئی ہوں۔ مجھے ٹیکنالوجی، دنیا، سائنس اور فلمی پروپمٹس کے بارے میں مکمل معلومات ہیں۔ میں آپ کی کس طرح تفصیلی مدد کر سکتا ہوں؟";
    } 
    else if(low.includes('website') || low.includes('purpose') || low.includes('ویب سائٹ') || low.includes('مقصد')) {
      res = lang === 'en-US' ? 
        "The MAN Huzaifa Website is a state-of-the-art AI Prompt Studio designed for professional filmmakers and digital artists. It functions as a bridge between raw scripts and high-quality cinematic visuals. By selecting your lines per scene, aspect ratio, and camera shots, this tool uses cutting-edge algorithms to generate highly detailed prompts for engines like Midjourney and DALL-E." :
        "مان حذیفہ ویب سائٹ ایک جدید ترین اے آئی پروپمٹ اسٹوڈیو ہے جسے پروفیشنل فلم میکرز اور ڈیجیٹل آرٹسٹس کے لیے ڈیزائن کیا گیا ہے۔ اس کا مقصد آپ کے لکھے ہوئے اسکرپٹ کو ایک تفصیلی اور شاندار فلمی منظر میں تبدیل کرنا ہے۔ آپ اس میں کیمرہ اینگل، اسٹائل اور سائز منتخب کر سکتے ہیں، جس کے بعد یہ آپ کو مڈجرنی (Midjourney) جیسے ٹولز کے لیے بہترین اور پرفیکٹ پروپمٹس بنا کر دیتا ہے۔";
    }
    else if(low.includes('prompt') || low.includes('پروپمٹ') || low.includes('create')) {
      res = lang === 'en-US' ? 
        "As a creative director, here is a highly detailed, cinematic prompt for you:\n\n'A sprawling futuristic cyberpunk city at midnight, illuminated by vibrant neon signs in pink and cyan. In the foreground, a sleek hover-car speeds past a wet street reflecting the glowing lights. Cinematic lighting, volumetric fog, 8k resolution, Unreal Engine 5 render, highly detailed, masterpiece. --ar 16:9 --v 6.0'\n\nYou can generate hundreds of these automatically in the Script Editor." :
        "ایک تخلیقی ڈائریکٹر کے طور پر، میں آپ کے لیے یہ انتہائی تفصیلی پروپمٹ پیش کرتا ہوں:\n\n'آدھی رات کے وقت ایک وسیع و عریض سائبر پنک شہر، جسے گلابی اور نیلے رنگ کی چمکدار نیون لائٹس نے روشن کیا ہوا ہے۔ سامنے ایک جدید اڑنے والی گاڑی گیلی سڑک کے اوپر سے گزر رہی ہے جس میں لائٹس کا عکس نظر آ رہا ہے۔ سینیمیٹک لائٹنگ، 8k ریزولوشن، انتہائی تفصیلی شاہکار۔ --ar 16:9 --v 6.0'\n\nآپ اسکرپٹ ایڈیٹر میں ایسے سینکڑوں پروپمٹس خود بخود بنا سکتے ہیں۔";
    }
    else if(low.includes('ai') || low.includes('technology') || low.includes('ٹیکنالوجی')) {
      res = lang === 'en-US' ? 
        "Artificial Intelligence has rapidly evolved. Current leading models include OpenAI's ChatGPT, Anthropic's Claude, and Google's Gemini for text, alongside Midjourney and Stable Diffusion for image generation. The future involves deeper integration into web development, cybersecurity, and blockchain technologies." :
        "آرٹیفیشل انٹیلیجنس بہت تیزی سے ترقی کر رہی ہے۔ آج کے دور میں چیٹ جی پی ٹی، کلاڈ (Claude) اور جیمینائی (Gemini) سب سے طاقتور ٹولز ہیں۔ تصویر بنانے کے لیے مڈجرنی سب سے آگے ہے۔ مستقبل میں اے آئی ویب ڈیولپمنٹ، سائبر سیکیورٹی اور بزنس کے ہر شعبے میں استعمال ہوگا۔";
    }
    else if(low.includes('car') || low.includes('vehicle') || low.includes('گاڑی')) {
      res = lang === 'en-US' ? 
        "In the automotive world, brands like Toyota focus on global reliability, while Tesla pioneers the Electric Vehicle (EV) and autonomous driving space. Hypercars like Ferrari push the boundaries of aerodynamic engineering and combustion engines." :
        "آٹوموبائل کی دنیا میں ٹویوٹا اپنی مضبوطی کے لیے جانا جاتا ہے، جبکہ ٹیسلا (Tesla) الیکٹرک گاڑیوں میں انقلاب لا رہا ہے۔ اس کے علاوہ فراری جیسی گاڑیاں اسپیڈ اور شاندار انجن کی وجہ سے مشہور ہیں۔";
    }
    else if(low.includes('history') || low.includes('تاریخ')) {
      res = lang === 'en-US' ? 
        "Human history is defined by major eras, from Ancient Civilizations like Egypt and Rome to the devastating World Wars of the 20th century. These events shaped modern international relations, borders, and global economics." :
        "انسانی تاریخ میں مصر اور روم جیسی قدیم تہذیبوں سے لے کر ورلڈ وار (World War) تک بہت سے اہم واقعات شامل ہیں۔ ان جنگوں اور سلطنتوں نے آج کی جدید دنیا اور ملکوں کی سرحدوں کو شکل دی ہے۔";
    }
    else {
      res = lang === 'en-US' ? 
        "That is a profound question. According to my Master Database, your point requires detailed exploration. To truly visualize this concept, I highly recommend using our 'Script Editor' to generate a multi-line cinematic prompt. What specific details would you like to explore next?" :
        "یہ واقعی ایک گہرا اور زبردست سوال ہے۔ میرے ماسٹر ڈیٹا بیس کے مطابق، اگر ہم اسے بصری شکل (Visual Form) دینا چاہیں تو ہماری ویب سائٹ کا اسکرپٹ ایڈیٹر اس کام کے لیے بہترین ہے۔ آپ مجھے اپنی ضرورت بتائیں اور میں آپ کو ایک تفصیلی اور پروفیشنل جواب دوں گا۔";
    }
    
    addChatMessage(res, 'bot');
    speak(res);
  }, 1000);
}

function speak(text) {
  if(!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  
  // Clean text for speech (remove markdown-like formatting if any)
  let cleanText = text.replace(/\*/g, '').replace(/--/g, '');
  
  const ut = new SpeechSynthesisUtterance(cleanText);
  ut.lang = state.chatLang; 
  ut.rate = 0.95; 
  ut.pitch = 1.0;
  window.speechSynthesis.speak(ut);
}

function addChatMessage(text, side) {
  const m = document.createElement('div'); m.className = `msg ${side}`; 
  m.innerHTML = text.replace(/\n/g, '<br>');
  $('chat-messages').appendChild(m); 
  $('chat-messages').scrollTop = $('chat-messages').scrollHeight;
}

function updateEstimation() {
  const text = $('script-textarea').value.trim();
  const lps = parseInt($('lines-per-scene').value) || 2;
  if (!text) { $('stat-words').textContent = '0'; $('stat-scenes').textContent = '0'; return; }
  const w = text.split(/\s+/).filter(Boolean).length;
  const s = text.split(/[.!?\n]+/).filter(x => x.trim().length > 5).length;
  const scenes = Math.max(1, Math.ceil(s / lps));
  $('stat-words').textContent = w.toLocaleString();
  $('stat-scenes').textContent = `~${scenes}`;
  state.sceneCount = scenes; state.promptCount = scenes; $('prompt-count').value = scenes;
  if(text.length > 5) show('step-analysis');
}

function analyseScript() {
  if (!$('script-textarea').value.trim()) { showToast('⚠ Enter script first.'); return; }
  updateEstimation();
  $('scene-msg').innerHTML = `<strong>MAN Master AI:</strong> Logical analysis successful. Identified <strong>${state.sceneCount} unique shots</strong>.`;
  show('step-settings'); smooth('step-analysis');
}

function generatePrompts() {
  const text = $('script-textarea').value.trim();
  if (!text) { showToast('⚠ Enter script first.'); return; }
  state.scriptText = text;
  const count = parseInt($('prompt-count').value) || state.promptCount;
  const lps = parseInt($('lines-per-scene').value) || 2;
  const ratio = state.selectedRatio || '16:9';
  show('step-results'); smooth('step-results');
  $('prompts-list').innerHTML = ''; $('loading').classList.remove('hidden');

  setTimeout(() => {
    const prompts = [];
    const styles = state.selectedStyles.join(', ') || 'Cinematic';
    const moods = state.selectedMoods.join(', ') || 'Epic';
    let sentences = state.scriptText.split(/[.!?\n]+/).filter(x => x.trim().length > 5);
    if(sentences.length === 0) sentences = [state.scriptText];

    for (let i = 0; i < count; i++) {
      let start = (i * lps) % sentences.length;
      let chunks = [];
      for(let j=0; j < lps; j++) {
        let idx = (start + j) % sentences.length;
        if(sentences[idx]) chunks.push(sentences[idx].trim());
      }
      const cam = state.selectedCameras[Math.floor(Math.random() * state.selectedCameras.length)] || CAMERA_SHOTS[i % CAMERA_SHOTS.length];
      const seed = Math.floor(Math.random() * 99999);
      prompts.push(`Shot ${i+1} [${cam}]: A professional ${styles} visualization of ${chunks.join(', ')}. Atmosphere: ${moods}. Optimized for ${ratio}. --v 6.0 --ar ${ratio} --style raw --seed ${seed}`);
    }
    state.generatedPrompts = prompts;
    $('loading').classList.add('hidden');
    renderPrompts(prompts);
  }, 1200);
}

function renderPrompts(prompts) {
  $('prompts-list').innerHTML = '';
  $('results-count').textContent = `${prompts.length} professional prompts ready`;
  prompts.forEach((t, i) => {
    const c = document.createElement('div'); c.className = 'prompt-card';
    c.innerHTML = `<p>${t}</p><button onclick="copyOne(${i})">⎘ Copy Shot ${i+1}</button>`;
    $('prompts-list').appendChild(c);
  });
}

window.copyOne = (i) => { navigator.clipboard.writeText(state.generatedPrompts[i]); showToast('✓ Copied!'); };
function copyAll() { navigator.clipboard.writeText(state.generatedPrompts.join('\n\n')); showToast('✓ All copied!'); }
function downloadTxt() {
  const b = new Blob([state.generatedPrompts.join('\n\n')], {type:'text/plain'});
  const u = URL.createObjectURL(b);
  const a = document.createElement('a'); a.href=u; a.download='man_master_prompts.txt'; a.click();
}

function updateFavCount() { if($('fav-count')) $('fav-count').textContent = state.favorites.length; }
function show(id) { if($(id)) $(id).classList.remove('hidden'); }
function smooth(id) { setTimeout(() => { if($(id)) $(id).scrollIntoView({behavior:'smooth',block:'start'}) }, 80); }
let toastTimer;
function showToast(msg) {
  const t = $('toast'); if(!t) return;
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.add('hidden'), 3000);
}
