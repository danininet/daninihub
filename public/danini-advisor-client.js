/* DANINI Advisor — three-question state machine; no live listing scrape or automated valuation. */
(() => {
  'use strict';
  const root = document.querySelector('[data-advisor]');
  if (!root) return;
  const lang = root.dataset.locale === 'de' ? 'de' : 'sr';
  const messages = lang === 'de' ? {
    loading: 'Eingabe wird vorbereitet …', missing: 'Angaben fehlen — beantworten Sie drei Fragen.',
    ready: 'Alle drei Antworten liegen vor. Dies ist eine Selbstauskunft, keine Fahrzeugprüfung.',
    invalid: 'Bitte https-Inserat, 17-stellige FIN oder Beschreibung (mindestens 30 Zeichen) eingeben.',
    contact: 'Name, gültige E-Mail und Datenschutzeinwilligung sind erforderlich.',
    captcha: 'Bitte die Sicherheitsprüfung abschließen.', unavailable: 'Anfragen sind derzeit nicht verfügbar.',
    sending: 'Anfrage wird übermittelt …', sent: 'Anfrage angenommen. Referenz: ',
    failure: 'Senden nicht möglich. Bitte später erneut versuchen.',
    green: 'Angabe bestätigt (nicht unabhängig geprüft)',
    amber: 'Nachweis offen / weitere Prüfung erforderlich',
    red: 'Kritischer Widerspruch — menschliche Prüfung erforderlich',
    unknown: 'Offen'
  } : {
    loading: 'Priprema unosa …', missing: 'Nedostaju podaci — odgovorite na tri pitanja.',
    ready: 'Sva tri odgovora su uneta. Ovo su izjave korisnika, a ne pregled vozila.',
    invalid: 'Unesite https oglas, VIN od 17 znakova ili opis od najmanje 30 znakova.',
    contact: 'Obavezni su ime, ispravna e-mail adresa i saglasnost za obradu.',
    captcha: 'Završite bezbednosnu proveru.', unavailable: 'Slanje upita trenutno nije dostupno.',
    sending: 'Slanje upita …', sent: 'Upit prihvaćen. Referenca: ',
    failure: 'Slanje nije uspelo. Pokušajte kasnije.',
    green: 'Potvrđeno prema korisniku (nije nezavisno provereno)',
    amber: 'Dokaz nedostaje / potrebna provera',
    red: 'Kritično neslaganje — potrebna ljudska provera',
    unknown: 'Nepoznato'
  };
  const el = id => root.querySelector('#' + id);
  const form = el('advisor-contact');
  // Keep native submission disabled without an inline handler forbidden by CSP.
  form?.addEventListener('submit', event => event.preventDefault());
  const cta = el('advisor-cta');
  const status = el('advisor-status');
  const input = el('listing');
  try { const saved = sessionStorage.getItem('danini-advisor-source-v1'); if (saved) { input.value = saved.slice(0,6000); sessionStorage.removeItem('danini-advisor-source-v1'); } } catch {}
  // Protected Workers AI analysis with an explicitly labelled rules fallback.
  const analysisPanel = document.createElement('section');
  analysisPanel.setAttribute('aria-label', lang === 'de' ? 'Inserat-Vorprüfung' : 'Preliminarna provera oglasa');
  analysisPanel.style.cssText='margin:1rem 0;padding:1rem;border:1px solid currentColor;border-radius:0.75rem;overflow-wrap:anywhere';
  // Normalize user-pasted public listing addresses without fetching protected portals.
  // Users often paste mobile share links without a scheme or with http://.
  const normalizedSource = raw => {
    const value = raw.trim();
    if (!value || /\s/.test(value) || value.length > 6000) return value;
    if (/^https?:\/\//i.test(value)) {
      try { const u = new URL(value); if (u.protocol === 'http:' && u.username === '' && u.password === '') { u.protocol = 'https:'; return u.href; } } catch {}
      return value;
    }
    if (/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:[\/?#][^\s]*)?$/i.test(value)) {
      try { const u = new URL('https://' + value); if (!u.username && !u.password) return u.href; } catch {}
    }
    return value;
  };
  const listingSource = () => normalizedSource(input.value);
  const previewListingUrl = source => {
    try { const u = new URL(source);
      if (u.protocol !== 'https:' || !u.hostname.includes('.') || u.username || u.password) return null;
      if (u.hostname === 'localhost' || /^(?:127|10|192\.168)\./.test(u.hostname)) return null;
      return u;
    } catch { return null; }
  };
  const analysisButton = document.createElement('button');
  analysisButton.type='button';
  analysisButton.className='advisor-analysis-button';
  analysisButton.textContent=lang==='de'?'Inserat oder Link prüfen':'Proveri oglas ili link';
  const analysisHelp=document.createElement('p');
  analysisHelp.textContent=lang==='de'?'Inseratlink einfügen und prüfen: zugängliche Fahrzeugdaten werden automatisch ausgewertet. Ist kein berechtigter Zugriff möglich, zeigen wir den Grund klar an. Keine Zahlung ohne eine tatsächliche Prüfung.':'Nalepite link i pokrenite proveru: dostupni podaci vozila analiziraju se automatski. Ako pristup podacima nije dozvoljen, jasno prikazujemo razlog. Nema naplate bez stvarne analize.';
  const screenshotInput=el('listing-screenshot');
  const captureButton=el('listing-capture-tab');
  const captureStatus=el('listing-capture-status');
  const capturePreview=el('listing-capture-preview');
  let capturedTabImage=null;
  const clearCapturedTab=()=>{
    capturedTabImage=null;
    if(capturePreview){capturePreview.hidden=true;capturePreview.removeAttribute('src');}
  };
  screenshotInput?.addEventListener('change',clearCapturedTab);
  // User-initiated, one-frame capture of a browser TAB. Never run continuously,
  // silently capture a screen/window, or pull the third-party page with fetch.
  captureButton?.addEventListener('click',async()=>{
    if(!navigator.mediaDevices?.getDisplayMedia){
      captureStatus.textContent=lang==='de'?'Tab-Freigabe wird in diesem Browser nicht unterstützt. Bitte Screenshot auswählen.':'Ovaj browser ne podržava deljenje taba. Izaberite screenshot.';
      return;
    }
    clearCapturedTab();
    let stream=null;
    captureButton.disabled=true;
    try{
      stream=await navigator.mediaDevices.getDisplayMedia({
        video:{displaySurface:'browser'},
        audio:false,
        preferCurrentTab:false,
        selfBrowserSurface:'exclude',
        surfaceSwitching:'exclude'
      });
      const track=stream.getVideoTracks()[0];
      if(!track||track.getSettings().displaySurface!=='browser'){
        throw Error('tab_required');
      }
      const video=document.createElement('video');
      video.muted=true;
      video.playsInline=true;
      video.srcObject=stream;
      await video.play();
      if(!video.videoWidth||!video.videoHeight)throw Error('empty_frame');
      const scale=Math.min(1,1400/Math.max(video.videoWidth,video.videoHeight));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(video.videoWidth*scale));
      canvas.height=Math.max(1,Math.round(video.videoHeight*scale));
      canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);
      let quality=.78;
      let image=canvas.toDataURL('image/jpeg',quality);
      while(image.length>1100000&&quality>.4){
        quality-=.12;
        image=canvas.toDataURL('image/jpeg',quality);
      }
      if(image.length>1100000)throw Error('image_too_large');
      capturedTabImage=image;
      capturePreview.src=image;
      capturePreview.hidden=false;
      captureStatus.textContent=lang==='de'?'Ein Bild des ausgewählten Tabs wurde erfasst. Prüfen Sie die Vorschau und klicken Sie auf „Inserat oder Link prüfen“.':'Jedna slika izabranog taba je preuzeta. Proverite prikaz i kliknite „Proveri oglas ili link“.';
    }catch(error){
      captureStatus.textContent=error?.message==='tab_required'
        ?(lang==='de'?'Bitte ausschließlich einen Browser-Tab auswählen, nicht den Bildschirm oder ein Fenster.':'Izaberite samo browser tab, ne ceo ekran ili prozor.')
        :(lang==='de'?'Tab-Erfassung nicht möglich. Bitte Screenshot auswählen.':'Nije moguće preuzeti tab. Izaberite screenshot.');
    }finally{
      stream?.getTracks().forEach(track=>track.stop());
      captureButton.disabled=false;
    }
  });
  const compressScreenshot=async file=>{
    if(!file) return null;
    if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>5*1024*1024)throw Error('invalid_image');
    const bmp=await createImageBitmap(file);
    try{
      const scale=Math.min(1,1400/Math.max(bmp.width,bmp.height));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(bmp.width*scale));
      canvas.height=Math.max(1,Math.round(bmp.height*scale));
      canvas.getContext('2d').drawImage(bmp,0,0,canvas.width,canvas.height);
      let quality=.78;
      let data=canvas.toDataURL('image/jpeg',quality);
      while(data.length>1100000&&quality>.4){quality-=.12;data=canvas.toDataURL('image/jpeg',quality);}
      if(data.length>1100000)throw Error('image_too_large');
      return data;
    }finally{bmp.close();}
  };
  const analysisOutput=document.createElement('div');
  analysisOutput.setAttribute('role','status');
  analysisOutput.setAttribute('aria-live','polite');
  analysisPanel.append(analysisButton,analysisHelp,analysisOutput);
  input.insertAdjacentElement('afterend',analysisPanel);
  analysisButton.addEventListener('click',async()=>{
    if(analysisButton.disabled)return;
    analysisButton.disabled=true;
    analysisOutput.textContent=lang==='de'?'Eingabe wird sicher geprüft …':'Bezbedna provera unosa …';
    try{
      const source=listingSource();
      const file=screenshotInput?.files?.[0];
      if (source !== input.value.trim()) { input.value = source; input.dispatchEvent(new Event('input', {bubbles:true})); }
      if(!source&&!file&&!capturedTabImage){analysisOutput.textContent=lang==='de'?'Bitte Link, Text oder Screenshot eingeben.':'Unesite link, tekst ili screenshot.';return;}
      // If Turnstile has not completed, show an honest preview. Never claim
      // vehicle analysis without a real provider response.
      const preview=previewListingUrl(source);
      if(preview && !file && !capturedTabImage && !captchaToken){
        const hostname=preview.hostname.replace(/^www\./,'');
        const platform=hostname.endsWith('mobile.de')?'mobile.de':hostname.endsWith('autoscout24.de')?'AutoScout24':hostname.endsWith('kleinanzeigen.de')?'Kleinanzeigen':hostname;
        analysisOutput.replaceChildren();
        const p=document.createElement('p');
        p.textContent=lang==='de'
          ? 'Link erkannt ('+platform+'). Bitte Sicherheitsprüfung bestätigen und erneut auf Prüfen klicken, damit verfügbare Inseratdaten geprüft werden können.'
          : 'Link prihvaćen ('+platform+'). Potvrdite bezbednosnu proveru i ponovo kliknite Proveri da se analiziraju dostupni podaci oglasa.';
        analysisOutput.append(p);
        const open=document.createElement('a');open.href=preview.href;open.target='_blank';open.rel='noopener noreferrer';
        open.textContent=lang==='de'?'Originalinserat öffnen':'Otvori originalni oglas';analysisOutput.append(open);
        return;
      }
      if(source && !preview && /^https?:\/\//i.test(source)) {analysisOutput.textContent=messages.invalid;return;}
      if(!captchaToken){analysisOutput.textContent=messages.captcha;return;}
      const image=capturedTabImage||await compressScreenshot(file);
      const res=await fetch('/api/vehicle-analysis',{method:'POST',headers:{'content-type':'application/json',accept:'application/json'},credentials:'same-origin',body:JSON.stringify({language:lang,source,...(image?{image}:{}),turnstileToken:captchaToken})});
      const data=await res.json();
      if(!res.ok){
        analysisOutput.textContent=data.message||(lang==='de'?'Prüfung nicht möglich: ':'Provera nije uspela: ')+String(data.error||res.status);
        return;
      }
      analysisOutput.replaceChildren();
      const line=(label,value)=>{
        const p=document.createElement('p');
        const b=document.createElement('strong');
        b.textContent=label+': ';
        p.append(b,document.createTextNode(String(value??'—')));
        analysisOutput.append(p);
      };
      line(lang==='de'?'Verfahren':'Metod',data.disclaimer);
      if(data.sourceType==='user_supplied_screenshot'){
        line(lang==='de'?'Bildverarbeitung':'Obrada slike',lang==='de'?'Sichtbare Inseratsangaben aus Ihrem Screenshot, nicht unabhängig bestätigt.':'Izdvojeni vidljivi podaci sa screenshota; bez nezavisne potvrde.');
      }
      if(data.sourceType==='licensed_listing'||data.sourceType==='authorized_listing'){
        line(lang==='de'?'Datenquelle':'Izvor podataka',data.sourcePlatform+' — '+(lang==='de'?'ausgelesene Inseratsangaben, nicht unabhängig geprüft':'izdvojeni navodi iz oglasa, nezavisno nepotvrđeni'));
        const open=document.createElement('a');open.href=data.sourceUrl;open.target='_blank';open.rel='noopener noreferrer';
        open.textContent=lang==='de'?'Originalinserat öffnen':'Otvori originalni oglas';open.className='advisor-email-fallback';analysisOutput.append(open);
      }
      if(data.sourceType==='listing_url'){
        line(lang==='de'?'Erkannte Quelle':'Prepoznat izvor',data.sourcePlatform);
        line(lang==='de'?'Inhalt abgerufen':'Sadržaj preuzet',lang==='de'?'Nein – keine Fahrzeugdaten verfügbar':'Ne – podaci o vozilu nisu dostupni');
        if(data.sourcePlatform==='mobile.de'&&data.providerStatus==='not_configured')
          line(lang==='de'?'Mobile.de API':'Mobile.de API',lang==='de'?'Noch kein lizenzierter Datenzugang eingerichtet':'Licencirani pristup podacima još nije podešen');
        const open=document.createElement('a');open.href=data.sourceUrl;open.target='_blank';open.rel='noopener noreferrer';open.textContent=lang==='de'?'Originalinserat beim Anbieter öffnen':'Otvori originalni oglas';analysisOutput.append(open);
      }
      if(data.sourceType==='listing_url'&&!data.listingFetched){
        const note=document.createElement('p');note.className='advisor-source-fallback';
        note.textContent=lang==='de'
          ?'Für diesen Link liegen DANINI keine lesbaren Fahrzeugangaben vor. Bitte wählen Sie oben einen Screenshot des Inserats und klicken Sie erneut auf „Inserat oder Link prüfen“. Daraus kann die KI sichtbare Daten auslesen.'
          :'Za ovaj link DANINI nema dostupne podatke o vozilu. Izaberite screenshot oglasa iznad i ponovo kliknite „Proveri oglas ili link“. AI tada može da izdvoji vidljive podatke.';
        analysisOutput.append(note);
        if(screenshotInput){const upload=document.createElement('button');upload.type='button';upload.textContent=lang==='de'?'Screenshot auswählen':'Izaberi screenshot';upload.className='advisor-analysis-button';upload.addEventListener('click',()=>screenshotInput.click());analysisOutput.append(upload);}
        if(captureButton){const takeTab=document.createElement('button');takeTab.type='button';takeTab.textContent=lang==='de'?'Geöffnetes Inserat-Tab erfassen':'Preuzmi sliku otvorenog taba';takeTab.className='advisor-analysis-button';takeTab.addEventListener('click',()=>captureButton.click());analysisOutput.append(takeTab);}
        return;
      }
      const names={brand:'Marka',model:'Model',year:'Godina',mileageKm:'Kilometraža (km)',priceEur:'Cena (EUR)',fuel:'Gorivo',gearbox:'Menjač'};
      const deNames={brand:'Marke',model:'Modell',year:'Baujahr',mileageKm:'Kilometer',priceEur:'Preis (EUR)',fuel:'Kraftstoff',gearbox:'Getriebe'};
      for(const [key,label] of Object.entries(lang==='de'?deNames:names))line(label,data.fields?.[key]);
      line(lang==='de'?'Fehlende Angaben':'Nedostajući podaci',(data.missing||[]).map(key => (lang==='de'?deNames:names)[key] || key).join(', ')||'—');
      for(const risk of data.warnings||[])line(lang==='de'?'Hinweis':'Napomena',risk);
      if(data.aiUsed===true){
        const aiSourceLabel = data.sourceType==='user_supplied_screenshot'
          ? (lang==='de'?'KI-Auswertung der Angaben aus dem hochgeladenen Screenshot':'AI analiza podataka sa dostavljenog screenshota')
          : data.sourceType==='authorized_listing'
            ? (lang==='de'?'KI-Auswertung aus berechtigt abgerufenen Inseratsangaben':'AI analiza dozvoljeno preuzetih podataka oglasa')
            : (lang==='de'?'KI-Auswertung des kopierten Inseratstextes':'AI analiza kopiranog teksta oglasa');
        line(lang==='de'?'KI-Status':'AI status',aiSourceLabel);
        if(data.aiModel)line(lang==='de'?'KI-Modell':'AI model',data.aiModel);
        for(const item of data.aiRisks||[])line(lang==='de'?'KI-Risiko (unbestätigt)':'AI rizik (nepotvrđeno)',item.evidence+' — '+item.concern);
        const aiTitle=document.createElement('strong');aiTitle.textContent=lang==='de'?'Weitere KI-Fragen an den Verkäufer':'Dodatna AI pitanja za prodavca';
        analysisOutput.append(aiTitle);
        const aiUl=document.createElement('ul');
        for(const q of data.aiSellerQuestions||[]){const li=document.createElement('li');li.textContent=q;aiUl.append(li);}
        analysisOutput.append(aiUl);
      }else if(data.sourceType!=='listing_url'){
        line(lang==='de'?'KI nicht verfügbar':'AI nije dostupan',lang==='de'?'Nur regelbasierte Vorprüfung; keine KI-Analyse ausgeführt.':'Prikazana je samo preliminarna provera; AI analiza nije izvršena.');
      }
      const h=document.createElement('strong');h.textContent=lang==='de'?'Fragen an den Verkäufer':'Pitanja za prodavca';analysisOutput.append(h);
      const ul=document.createElement('ul');
      for(const q of data.questions||[]){const li=document.createElement('li');li.textContent=q;ul.append(li);}
      analysisOutput.append(ul);
      const next=document.createElement('a');
      next.href='#advisor-contact';
      next.textContent=lang==='de'?'Feedback zum Pilot senden':'Pošalji utisak o pilot fazi';
      next.className='advisor-email-fallback';
      analysisOutput.append(next);
    }catch{analysisOutput.textContent=lang==='de'?'Verbindung fehlgeschlagen. Bitte erneut versuchen.':'Veza nije uspela. Pokušajte ponovo.';}
    finally{analysisButton.disabled=false;captchaToken='';if(window.turnstile&&captchaWidget!==null)window.turnstile.reset(captchaWidget);}
  });
  const answers = [null, null, null];
  let phase = 'idle', busy = false, captchaToken = '', captchaWidget = null;
  let serviceEnabled = false;
  const stateRows = [...root.querySelectorAll('[data-risk-row]')];
  const update = () => {
    const done = answers.every(a => a !== null);
    if (cta) cta.disabled = !done || busy;
    phase = busy ? 'submitting' : done ? 'complete' : 'missing_data';
    status.textContent = done ? messages.ready : messages.missing;
    stateRows.forEach((row, i) => {
      const a = answers[i];
      const dot = row.querySelector('.dot');
      dot.className = 'dot ' + (a === null ? 'neutral' : a === 'confirmed' ? 'green' : a === 'missing' ? 'yellow' : 'red');
      row.querySelector('[data-risk-label]').textContent = a === null ? messages.unknown : a === 'confirmed' ? messages.green : a === 'missing' ? messages.amber : messages.red;
    });
  };
  phase = 'loading';
  status.textContent = messages.loading;
  root.querySelectorAll('[data-question]').forEach((card, i) => {
    card.querySelectorAll('button[data-answer]').forEach(button => {
      button.disabled = false;
      button.addEventListener('click', () => {
        if (busy) return;
        answers[i] = button.dataset.answer;
        card.querySelectorAll('button[data-answer]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
        update();
      });
    });
  });
  input.addEventListener('input', () => {
    el('vehicle-identifier').textContent = (input.value.trim().slice(0,180) || '—');
  });
  // The handoff sets textarea.value programmatically; dispatch input so previews update.
  input.dispatchEvent(new Event('input', { bubbles: true }));
  const costs = ['cost-price','cost-transport','cost-fees','cost-check'].map(el);
  const total = el('cost-total');
  const completeness = el('cost-completeness');
  const budget = el('cost-budget');
  const budgetResult = el('cost-budget-result');
  if (total && costs.every(Boolean)) {
    const de = lang === 'de';
    const numberFormat = new Intl.NumberFormat(de ? 'de-DE' : 'sr-RS', { style:'currency', currency:'EUR' });
    const names = de ? ['Kaufpreis','Transport','Steuern / Abgaben','Fahrzeugprüfung'] : ['cena vozila','prevoz','porezi / dažbine','pregled vozila'];
    // Null means unknown, not zero. Reject bad number input and fractions of a cent.
    const parse = field => {
      if (!field.validity.valid) return NaN;
      const value = field.value.trim();
      if (value === '') return null;
      const n = Number(value);
      return Number.isFinite(n) && n >= 0 && n <= 10000000 ? Math.round(n * 100) : NaN;
    };
    const showBudget = (message,state='') => {
      if (!budgetResult) return;
      budgetResult.textContent = message;
      budgetResult.dataset.state = state;
    };
    const recalculate = () => {
      const nums = costs.map(parse);
      const invalid = nums.some(n => Number.isNaN(n));
      if (invalid) {
        total.textContent = de ? 'Ungültiger Betrag' : 'Neispravan iznos';
        if (completeness) completeness.textContent = de ? 'Bitte ungültige Kostenangaben korrigieren.' : 'Ispravi neispravne iznose troškova.';
        showBudget(de ? 'Budgetvergleich erst nach Korrektur möglich.' : 'Poređenje sa budžetom je moguće nakon ispravke.', 'invalid');
        return;
      }
      const missing = names.filter((_,i) => nums[i] === null);
      const known = nums.length - missing.length;
      const cents = nums.reduce((sum,n) => sum + (n ?? 0), 0);
      total.textContent = known === 0
        ? (de ? 'Beträge eingeben' : 'Unesite iznose')
        : (de ? 'Zwischensumme: ' : 'Zbir poznatih troškova: ') + numberFormat.format(cents / 100);
      if (completeness) {
        const progress = de ? known + ' von 4 Kostenangaben erfasst.' : 'Uneto ' + known + ' od 4 troška.';
        completeness.textContent = progress + (missing.length
          ? (de ? ' Noch offen: ' : ' Još nepoznato: ') + missing.join(', ') + '.'
          : (de ? ' Weitere Kosten sind weiterhin möglich.' : ' I dalje su mogući drugi troškovi.'));
      }
      const budgetCents = budget ? parse(budget) : null;
      if (Number.isNaN(budgetCents)) {
        showBudget(de ? 'Ungültiges Budget.' : 'Neispravan budžet.', 'invalid');
      } else if (budgetCents === null) {
        showBudget(de ? 'Optionales Budget für den Vergleich eingeben.' : 'Za poređenje unesi opcioni budžet.');
      } else if (known === 0) {
        showBudget(de ? 'Für den Vergleich mindestens einen Kostenbetrag eingeben.' : 'Za poređenje unesi najmanje jedan trošak.');
      } else {
        const difference = budgetCents - cents;
        const amount = numberFormat.format(Math.abs(difference) / 100);
        if (difference < 0) {
          showBudget((de ? 'Bekannte Kosten überschreiten das Budget um ' : 'Poznati troškovi premašuju budžet za ') + amount + '.', 'over');
        } else {
          showBudget((de ? 'Budget abzüglich bekannter Kosten: ' : 'Budžet umanjen za poznate troškove: ') + amount + (de ? '. Offene und weitere Kosten nicht berücksichtigt.' : '. Nepoznati i dodatni troškovi nisu uračunati.'), 'within');
        }
      }
    };
    costs.forEach(field => field.addEventListener('input', recalculate));
    if (budget) budget.addEventListener('input', recalculate);
    recalculate();
  }
  update();
  const validSource = value => {
    const v = value.trim();
    if (/^[A-HJ-NPR-Z0-9]{17}$/i.test(v)) return true;
    if (v.length >= 30 && v.length <= 6000 && !/^https?:\/\//i.test(v)) return true;
    try {
      const u = new URL(v);
      return u.protocol === 'https:' && !!u.hostname && !u.username && !u.password && v.length <= 6000;
    } catch { return false; }
  };
  if (!form || !cta) return;
  const feedback = el('advisor-feedback');
  const show = message => { feedback.textContent = message; };
  function loadTurnstile(sitekey) {
    if (!sitekey || typeof sitekey !== 'string') return;
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = () => {
      if (!window.turnstile) return;
      captchaWidget = window.turnstile.render(el('advisor-turnstile'), {
        sitekey,
        callback: token => { captchaToken = token; },
        'expired-callback': () => { captchaToken = ''; },
        'error-callback': () => { captchaToken = ''; }
      });
    };
    script.onerror = () => show(messages.unavailable);
    document.head.appendChild(script);
  }
  fetch('/api/lead/status', { headers: { accept: 'application/json' }, credentials: 'same-origin' })
    .then(r => r.ok ? r.json() : null)
    .then(data => {
      serviceEnabled = data?.enabled === true;
      if (data?.turnstileSiteKey) loadTurnstile(data.turnstileSiteKey);
      if (!serviceEnabled) show(messages.unavailable);
    }).catch(() => show(messages.unavailable));
  cta.addEventListener('click', async () => {
    if (cta.disabled || !answers.every(a => a !== null) || busy) return;
    const source = listingSource();
    if (source !== input.value.trim()) { input.value = source; input.dispatchEvent(new Event('input', {bubbles:true})); }
    if (!validSource(source)) { show(messages.invalid); input.focus(); return; }
    if (!form.reportValidity() || !el('advisor-consent').checked) { show(messages.contact); return; }
    if (!serviceEnabled) { show(messages.unavailable); return; }
    if (!captchaToken) { show(messages.captcha); return; }
    const payload = {
      language: lang, source,
      answers: answers.map((value, index) => ({ question: index + 1, status: value })),
      name: el('advisor-name').value.trim(),
      email: el('advisor-email').value.trim(),
      consent: el('advisor-consent').checked,
      'cf-turnstile-response': captchaToken
    };
    busy = true;
    update();
    show(messages.sending);
    try {
      const response = await fetch('/api/ai-intake', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(payload)
      });
      const data = await response.json();
      if (!response.ok || !data.accepted) throw new Error('REJECTED');
      show(messages.sent + String(data.reference || '—'));
    } catch {
      show(messages.failure);
    } finally {
      busy = false;
      captchaToken = '';
      if (window.turnstile && captchaWidget !== null) window.turnstile.reset(captchaWidget);
      update();
    }
  });
})();