// Quote request form: linked province → district → subdistrict → postcode, location button, validation, thank-you card.
// Sends to the company's Google Form when the form has data-gform + data-entries; with data-preview it only shows the card.
(() => {
  const form = document.querySelector('form.qf');
  if (!form) return;

  const AREAS = window.ITEC_AREAS || {};                     // js/thai-areas.js: { province: { district: { postcode: 'subdistrict subdistrict …' } } }
  const OTHER = 'จังหวัดอื่นๆ', BKK = 'กรุงเทพมหานคร';
  const $ = id => document.getElementById(id);
  const prov = $('qf-province'), dist = $('qf-district'), sub = $('qf-subdistrict'), postcode = $('qf-postcode');
  const typed = [[prov, $('qf-province-other')], [dist, $('qf-district-other')], [sub, $('qf-subdistrict-other')]];

  // province → district → subdistrict → postcode: each choice fills in the next list, the postcode comes by itself (and can be corrected)
  const fill = (el, first, list) => { el.innerHTML = `<option value="">${first}</option>` + list.map(x => `<option>${x}</option>`).join(''); el.disabled = !list.length; };
  const thai = (x, y) => x.localeCompare(y, 'th');
  const codes = () => AREAS[prov.value]?.[dist.value] || {};
  const syncPostcode = () => {
    const c = codes(), all = Object.keys(c);
    postcode.value = all.find(z => sub.value && c[z].split(' ').includes(sub.value)) || (all.length === 1 ? all[0] : '');
    postcode.setCustomValidity('');
  };
  const syncSub = () => { fill(sub, dist.value ? '— เลือกแขวง / ตำบล —' : '— เลือกอำเภอก่อน —', Object.values(codes()).flatMap(v => v.split(' ')).sort(thai)); syncPostcode(); };
  const syncDist = () => {
    const other = prov.value === OTHER;                      // outside the usual area: the three names are typed instead
    typed.forEach(([list, text], i) => { text.hidden = !other; if (i) list.hidden = other; text.required = other && i < 2; });
    dist.required = !other;
    $('qf-postcode-hint').textContent = other ? 'ถ้าทราบ' : 'ขึ้นให้เอง แก้ได้';
    fill(dist, prov.value ? '— เลือกเขต / อำเภอ —' : '— เลือกจังหวัดก่อน —', Object.keys(AREAS[prov.value] || {}).sort(thai));
    syncSub();
  };
  fill(prov, '— เลือกจังหวัด —', [...Object.keys(AREAS), OTHER]);
  prov.addEventListener('change', syncDist);
  dist.addEventListener('change', syncSub);
  sub.addEventListener('change', syncPostcode);

  // an address or a map link: only the chosen one is asked for
  const byAddress = $('qf-by-address'), byMap = $('qf-by-map');
  const syncPlace = () => {
    const map = form.elements.place.value === 'map';
    byAddress.hidden = byAddress.disabled = map; byMap.hidden = byMap.disabled = !map;
  };
  [...form.elements.place].forEach(r => r.addEventListener('change', syncPlace));
  const start = () => { syncDist(); syncPlace(); };
  start();

  // location: this device's position, a pasted Google Maps link, or just the name of the place
  const loc = $('qf-location'), locBtn = $('qf-locate'), locNote = $('qf-locate-note'), locHint = locNote.textContent;
  locBtn.addEventListener('click', () => {
    if (!navigator.geolocation) { locNote.textContent = 'เครื่องนี้หาตำแหน่งไม่ได้ วางลิงก์หรือพิมพ์ชื่อสถานที่แทนได้'; return; }
    locNote.textContent = 'กำลังหาตำแหน่ง…';
    navigator.geolocation.getCurrentPosition(
      p => { loc.value = `https://maps.google.com/?q=${p.coords.latitude.toFixed(6)},${p.coords.longitude.toFixed(6)}`; locNote.textContent = 'ได้ตำแหน่งแล้ว ใช้ได้ถ้ากรอกอยู่ที่หน่วยงาน'; },
      () => { locNote.textContent = 'ไม่ได้รับอนุญาตให้ใช้ตำแหน่ง วางลิงก์หรือพิมพ์ชื่อสถานที่แทนได้'; },
      { enableHighAccuracy: true, timeout: 12000 });
  });

  postcode.addEventListener('input', () => { postcode.value = postcode.value.replace(/\D/g, '').slice(0, 5); });

  const status = $('qf-status'), thanks = $('qf-thanks');
  const fail = msg => { status.textContent = msg; status.hidden = false; };
  $('qf-again').addEventListener('click', () => { form.classList.remove('done'); thanks.hidden = true; form.elements.org.focus(); });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    status.hidden = true;
    if (form.elements.website.value) return;                 // honeypot
    if (!form.checkValidity()) { form.reportValidity(); return; }
    const f = new FormData(form), one = k => (f.get(k) || '').toString().trim(), many = k => f.getAll(k).join(', ');
    const [province, district, subdistrict] = typed.map(([list, text]) => prov.value === OTHER ? one(text.name) : one(list.name));   // all empty when a map link was sent
    const pre = province === BKK ? ['แขวง', 'เขต', ''] : ['ต.', 'อ.', 'จ.'];
    const area = [[pre[0], subdistrict], [pre[1], district], [pre[2], province], ['', one('postcode')]].filter(x => x[1]).map(x => x.join('')).join(' ');
    const answers = {
      org: one('org'), type: one('type'), name: one('name'), tel: one('tel'), email: one('email'),
      province, district, subdistrict, postcode: one('postcode'), address: one('address'), location: one('location'),
      waste: many('waste'), weight: one('weight'), freq: one('freq'), bins: one('bins'), days: many('days'), note: one('note')
    };
    // for the current Google Form (fewer questions): everything that has no question of its own rides along in "ที่อยู่",
    // and the weight goes to the nearest of its old choices (the exact one is in the text too)
    const LEGACY_WEIGHT = { 'ไม่เกิน 20 กก.': '0-20  กิโลกรัม', '21–40 กก.': 'ไม่เกิน 40 กิโลกรัม', '41–60 กก.': 'ไม่เกิน 60 กิโลกรัม', '61–80 กก.': 'ไม่เกิน 80 กิโลกรัม',
      '81–100 กก.': 'มากกว่า 100 กิโลกรัม', '101–200 กก.': 'มากกว่า 100 กิโลกรัม', 'มากกว่า 200 กก.': 'มากกว่า 100 กิโลกรัม', 'ยังไม่แน่ใจ': '0-20  กิโลกรัม' };
    const extra = [['ประเภท', answers.type], ['ชนิดขยะ', answers.waste], ['น้ำหนัก/เดือน', answers.weight], ['ถัง/ถุงแดง', answers.bins], ['วันสะดวก', answers.days], ['หมายเหตุ', answers.note]]
      .filter(r => r[1]).map(([k, v]) => `${k}: ${v}`);
    answers.addressFull = [answers.address, area || 'ดูที่อยู่จากแผนที่', answers.location && 'แผนที่: ' + answers.location, extra.length && '— ' + extra.join(' · ')].filter(Boolean).join('\n');
    answers.weightLegacy = LEGACY_WEIGHT[answers.weight] || '0-20  กิโลกรัม';
    answers.emailOrDash = answers.email || '-';
    const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
    try {
      if (!form.dataset.preview) {
        // data-entries: { "fields": { answerKey: "entry.123", … }, "fixed": { "entry.456": "-" } }
        const map = JSON.parse(form.dataset.entries || '{}'), body = new URLSearchParams();
        for (const [k, id] of Object.entries(map.fields || {})) {
          if (k === 'waste' || k === 'days') f.getAll(k).forEach(x => body.append(id, x));   // checkbox questions: one value per ticked box
          else body.append(id, answers[k]);
        }
        for (const [id, v] of Object.entries(map.fixed || {})) body.append(id, v);
        await fetch(form.dataset.gform, { method: 'POST', mode: 'no-cors', body });   // Google doesn't let other sites read the reply
      }
      form.reset(); start(); locNote.textContent = locHint; form.classList.add('done'); thanks.hidden = false;
      thanks.focus({ preventScroll: true }); form.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch {
      fail('ส่งไม่สำเร็จ กรุณาลองอีกครั้ง หรือโทร ' + (window.ITEC_INFO?.phone || '061-694-2944'));
    } finally { btn.disabled = false; }
  });
})();
