(function(){
  "use strict";

  /* ---------------- storage keys ---------------- */
  var SURVEYS_KEY = "ves_surveys_v1";
  var DRAFT_KEY   = "ves_draft_v1";
  var PROFILE_KEY = "ves_profile_v1";
  var THEME_KEY   = "ves_theme_v1";
  var SYNC_KEY    = "ves_sync_settings_v1";
  var DEVICE_KEY  = "ves_device_id_v1";

  /* ---------------- utilities ---------------- */
  function uid(){ return "id" + Date.now().toString(36) + Math.random().toString(36).slice(2,8); }
  function $(id){ return document.getElementById(id); }
  function toast(msg){
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._h);
    toast._h = setTimeout(function(){ t.classList.remove("show"); }, 2200);
  }
  function todayISO(){
    var d = new Date();
    return d.getFullYear() + "-" + String(d.getMonth()+1).padStart(2,"0") + "-" + String(d.getDate()).padStart(2,"0");
  }
  function fmtNum(v){
    if (v === null || v === undefined || v === "" || isNaN(v)) return "—";
    var n = Number(v);
    if (Math.abs(n) >= 1000) return n.toLocaleString(undefined,{maximumFractionDigits:1});
    if (Math.abs(n) >= 1) return n.toLocaleString(undefined,{maximumFractionDigits:2});
    return n.toLocaleString(undefined,{maximumFractionDigits:4});
  }
  function generateChartId(){
    var d = new Date();
    var ymd = d.getFullYear() + String(d.getMonth()+1).padStart(2,"0") + String(d.getDate()).padStart(2,"0");
    var suffix = Math.random().toString(36).slice(2,6).toUpperCase();
    return "VES-" + ymd + "-" + suffix;
  }
  function ensureChartId(survey){
    if (!survey.chartId) survey.chartId = generateChartId();
    return survey;
  }

  /* ---------------- state ---------------- */
  var emptyReading = function(){ return {id: uid(), ab2:"", mn2:"", rho:""}; };
  var current = {
    id: uid(),
    siteName:"", clientName:"", chartId: generateChartId(), projectOffice:"", district:"", dsDivision:"", lat:"", lng:"", kandE:"", kandN:"", date: todayISO(), vesNo:"",
    operator:"", array:"Schlumberger", remarks:"",
    readings: [emptyReading(), emptyReading(), emptyReading(), emptyReading()],
    attachments: [],
    createdAt: Date.now(), updatedAt: Date.now()
  };

  function safeSetItem(key, value){
    try{ localStorage.setItem(key, value); return true; }
    catch(e){ return false; }
  }

  function loadSurveys(){
    try{ return JSON.parse(localStorage.getItem(SURVEYS_KEY)) || []; }catch(e){ return []; }
  }
  function saveSurveys(list){
    return safeSetItem(SURVEYS_KEY, JSON.stringify(list));
  }
  function loadProfile(){
    try{
      return JSON.parse(localStorage.getItem(PROFILE_KEY)) || {
        org:"National Water Supply & Drainage Board — Sri Lanka",
        office:"", contact:"", logo:""
      };
    }catch(e){
      return {org:"National Water Supply & Drainage Board — Sri Lanka", office:"", contact:"", logo:""};
    }
  }
  function saveProfile(p){ localStorage.setItem(PROFILE_KEY, JSON.stringify(p)); }

  /* ---------------- device id ---------------- */
  function getDeviceId(){
    var id = localStorage.getItem(DEVICE_KEY);
    if (!id){ id = uid(); localStorage.setItem(DEVICE_KEY, id); }
    return id;
  }

  /* ---------------- server sync ---------------- */
  function loadSyncSettings(){
    try{ return JSON.parse(localStorage.getItem(SYNC_KEY)) || {baseUrl:"", apiKey:"", lastSync:0}; }
    catch(e){ return {baseUrl:"", apiKey:"", lastSync:0}; }
  }
  function saveSyncSettings(s){ localStorage.setItem(SYNC_KEY, JSON.stringify(s)); }

  function apiFetch(path, options){
    var s = loadSyncSettings();
    if (!s.baseUrl) return Promise.reject(new Error("No server configured"));
    var base = s.baseUrl.replace(/\/+$/,"");
    options = options || {};
    options.headers = Object.assign({
      "Content-Type": "application/json",
      "x-api-key": s.apiKey || ""
    }, options.headers || {});
    return fetch(base + path, options).then(function(res){
      if (!res.ok){
        return res.text().then(function(txt){
          var body = {};
          try { body = JSON.parse(txt) || {}; } catch(e) { body = {}; }
          var msg = body.error;
          if (!msg && txt && txt.length < 300) msg = "Server responded " + res.status + ": " + txt.replace(/\s+/g," ").trim();
          if (!msg){
            if (res.status === 404) msg = "The server's API was not found (404). The 'api' folder may be missing from your GitHub repository.";
            else if (res.status === 401 || res.status === 403) msg = "The server refused the request (" + res.status + "). Check the API key.";
            else msg = "Server responded " + res.status;
          }
          var e = new Error(msg);
          e.status = res.status;
          throw e;
        });
      }
      return res.json();
    }, function(){
      // fetch itself failed: no internet, or the address is wrong
      var e = new Error("Could not reach the server — check the internet connection and the Server URL.");
      e.offline = true;
      throw e;
    });
  }

  function surveyToPayload(s){
    return {
      siteName: s.siteName, clientName: s.clientName, chartId: s.chartId,
      projectOffice: s.projectOffice, district: s.district, dsDivision: s.dsDivision,
      lat: s.lat, lng: s.lng, kandE: s.kandE, kandN: s.kandN, date: s.date, vesNo: s.vesNo,
      operator: s.operator, array: s.array, remarks: s.remarks, readings: s.readings, attachments: s.attachments || [],
      createdAt: s.createdAt, updatedAt: s.updatedAt, deviceId: getDeviceId()
    };
  }
  function payloadToSurvey(id, p){
    return {
      id: id, siteName: p.siteName||"", clientName: p.clientName||"", chartId: p.chartId||"",
      projectOffice: p.projectOffice||"", district: p.district||"", dsDivision: p.dsDivision||"",
      lat: p.lat||"", lng: p.lng||"", kandE: p.kandE||"", kandN: p.kandN||"", date: p.date||"",
      vesNo: p.vesNo||"", operator: p.operator||"", array: p.array||"Schlumberger",
      remarks: p.remarks||"", readings: p.readings || [], attachments: p.attachments || [],
      createdAt: p.createdAt || Date.now(), updatedAt: p.updatedAt || Date.now()
    };
  }

  // Vercel rejects any single request bigger than about 4.5 MB, so check
  // first and give a clear message instead of a mysterious failure.
  var MAX_SYNC_BYTES = 4 * 1024 * 1024;
  function pushSurvey(survey){
    var body = JSON.stringify(surveyToPayload(survey));
    if (body.length > MAX_SYNC_BYTES){
      return Promise.reject(new Error("This survey is too large to sync (" + fmtBytes(body.length) +
        "). Remove some photos/files, then save again."));
    }
    return apiFetch("/api/surveys/" + encodeURIComponent(survey.id), {
      method: "PUT", body: body
    });
  }

  function pushAllLocal(){
    var list = loadSurveys();
    if (list.length === 0){ toast("No local surveys to push"); return; }
    toast("Pushing " + list.length + " survey(s)…");
    var chain = Promise.resolve();
    var ok = 0, fail = 0;
    var firstError = "";
    list.forEach(function(s){
      chain = chain.then(function(){
        return pushSurvey(s).then(function(){ ok++; }).catch(function(err){
          fail++;
          if (!firstError) firstError = (err && err.message) || "unknown error";
        });
      });
    });
    chain.then(function(){
      if (ok){
        var s = loadSyncSettings(); s.lastSync = Date.now(); saveSyncSettings(s);
        renderLastSyncNote();
      }
      toast("Pushed " + ok + " survey(s)" + (fail ? (", " + fail + " failed — " + firstError) : ""));
    });
  }

  // The server's list leaves out the heavy photo/file data (to stay under
  // Vercel's response size limit), so for every survey that is new or newer
  // than our local copy we download its full version one at a time.
  function pullAll(){
    return apiFetch("/api/surveys", {method:"GET"}).then(function(rows){
      var local = loadSurveys();
      var byId = {};
      local.forEach(function(s){ byId[s.id] = s; });

      var needed = rows.filter(function(row){
        var existing = byId[row.id];
        return !existing || (row.updatedAt || 0) > (existing.updatedAt || 0);
      });

      var failed = 0;
      var chain = Promise.resolve();
      needed.forEach(function(row){
        chain = chain.then(function(){
          return apiFetch("/api/surveys/" + encodeURIComponent(row.id), {method:"GET"})
            .then(function(full){ byId[row.id] = payloadToSurvey(full.id, full); })
            .catch(function(){ failed++; });
        });
      });

      return chain.then(function(){
        var merged = Object.keys(byId).map(function(k){ return byId[k]; })
          .sort(function(a,b){ return (b.updatedAt||0) - (a.updatedAt||0); });
        saveSurveys(merged);
        if (!failed){
          var s = loadSyncSettings(); s.lastSync = Date.now(); saveSyncSettings(s);
          renderLastSyncNote();
        } else {
          toast(failed + " survey(s) could not be downloaded — try Pull again");
        }
        return merged;
      });
    });
  }

  function renderLastSyncNote(){
    var el = $("lastSyncNote");
    if (!el) return;
    var s = loadSyncSettings();
    if (!s.baseUrl){ el.textContent = "Not connected to a server yet."; return; }
    el.textContent = s.lastSync
      ? ("Last synced: " + new Date(s.lastSync).toLocaleString())
      : "Connected — not synced yet.";
  }

  function saveDraft(){
    var ok = safeSetItem(DRAFT_KEY, JSON.stringify(current));
    if (!ok) toast("⚠ Storage is full — remove a photo/file or export & clear old surveys");
    return ok;
  }
  function loadDraft(){
    try{
      var d = JSON.parse(localStorage.getItem(DRAFT_KEY));
      if (d && d.readings && d.readings.length) return d;
    }catch(e){}
    return null;
  }

  /* ---------------- tabs ---------------- */
  var panels = {
    survey: $("panel-survey"), report: $("panel-report"),
    saved: $("panel-saved"), tools: $("panel-tools")
  };
  document.querySelectorAll(".tabbtn").forEach(function(btn){
    btn.addEventListener("click", function(){
      document.querySelectorAll(".tabbtn").forEach(function(b){ b.classList.remove("active"); });
      btn.classList.add("active");
      Object.keys(panels).forEach(function(k){ panels[k].classList.remove("active"); });
      var tab = btn.getAttribute("data-tab");
      panels[tab].classList.add("active");
      if (tab === "report") renderReport();
      if (tab === "saved") renderSavedList();
    });
  });

  /* ---------------- theme ---------------- */
  function applyTheme(t){
    document.documentElement.setAttribute("data-theme", t);
    localStorage.setItem(THEME_KEY, t);
  }
  $("themeToggleBtn").addEventListener("click", function(){
    var cur = document.documentElement.getAttribute("data-theme") || "light";
    applyTheme(cur === "dark" ? "light" : "dark");
  });
  applyTheme(localStorage.getItem(THEME_KEY) || "light");

  /* ---------------- coordinate conversion: WGS 84 <-> Kandawala / Sri Lanka Grid ----------------
     Kandawala / Sri Lanka Grid = EPSG:5234 (Transverse Mercator on the Everest 1830 (1937) ellipsoid).
     Datum shift Kandawala -> WGS 84 = EPSG:1157 geocentric translation (-97, 787, 86) m. EPSG quotes about
     20-35 m accuracy for that shift, so a converted position is approximate; a surveyed value is better. */
  var Geo = (function(){
    var RAD = Math.PI / 180;
    var WGS = {a: 6378137, f: 1 / 298.257223563};
    var EVR = {a: 6377276.345, f: 1 / 300.8017};
    var SHIFT = {dx: -97, dy: 787, dz: 86};                 // Kandawala -> WGS 84
    var TM = {lat0: 7.00048027777778, lon0: 80.7717111111111, k0: 0.9999238418, e0: 200000, n0: 200000};

    function toEcef(latDeg, lonDeg, ell){
      var lat = latDeg * RAD, lon = lonDeg * RAD;
      var e2 = 2 * ell.f - ell.f * ell.f, s = Math.sin(lat), c = Math.cos(lat);
      var N = ell.a / Math.sqrt(1 - e2 * s * s);
      return {x: N * c * Math.cos(lon), y: N * c * Math.sin(lon), z: N * (1 - e2) * s};
    }
    function fromEcef(p, ell){
      var e2 = 2 * ell.f - ell.f * ell.f;
      var lon = Math.atan2(p.y, p.x), r = Math.sqrt(p.x * p.x + p.y * p.y);
      var lat = Math.atan2(p.z, r * (1 - e2));
      for (var i = 0; i < 10; i++){
        var s = Math.sin(lat), N = ell.a / Math.sqrt(1 - e2 * s * s);
        lat = Math.atan2(p.z + e2 * N * s, r);
      }
      return {lat: lat / RAD, lon: lon / RAD};
    }
    function datum(latDeg, lonDeg, from, to, sign){
      var p = toEcef(latDeg, lonDeg, from);
      p = {x: p.x + sign * SHIFT.dx, y: p.y + sign * SHIFT.dy, z: p.z + sign * SHIFT.dz};
      return fromEcef(p, to);
    }

    // Transverse Mercator (Krueger series, sub-millimetre inside Sri Lanka)
    var n = EVR.f / (2 - EVR.f);
    var n2 = n * n, n3 = n2 * n, n4 = n3 * n;
    var A = EVR.a / (1 + n) * (1 + n2 / 4 + n4 / 64);
    var alpha = [n / 2 - 2 * n2 / 3 + 5 * n3 / 16, 13 * n2 / 48 - 3 * n3 / 5, 61 * n3 / 240];
    var beta = [n / 2 - 2 * n2 / 3 + 37 * n3 / 96, n2 / 48 + n3 / 15, 17 * n3 / 480];
    var delta = [2 * n - 2 * n2 / 3 - 2 * n3, 7 * n2 / 3 - 8 * n3 / 5, 56 * n3 / 15];
    var c2 = 2 * Math.sqrt(n) / (1 + n);

    function tmXiEta(latDeg, dLon){
      var phi = latDeg * RAD, sp = Math.sin(phi);
      var t = Math.sinh(Math.atanh(sp) - c2 * Math.atanh(c2 * sp));
      var xiP = Math.atan2(t, Math.cos(dLon));
      var etaP = Math.atanh(Math.sin(dLon) / Math.sqrt(1 + t * t));
      var xi = xiP, eta = etaP;
      for (var j = 1; j <= 3; j++){
        xi += alpha[j - 1] * Math.sin(2 * j * xiP) * Math.cosh(2 * j * etaP);
        eta += alpha[j - 1] * Math.cos(2 * j * xiP) * Math.sinh(2 * j * etaP);
      }
      return {xi: xi, eta: eta};
    }
    var XI0 = tmXiEta(TM.lat0, 0).xi;

    function kandawalaGrid(latK, lonK){
      var r = tmXiEta(latK, (lonK - TM.lon0) * RAD);
      return {e: TM.e0 + TM.k0 * A * r.eta, n: TM.n0 + TM.k0 * A * (r.xi - XI0)};
    }
    function kandawalaGeo(e, nn){
      var xi = XI0 + (nn - TM.n0) / (TM.k0 * A), eta = (e - TM.e0) / (TM.k0 * A);
      var xiP = xi, etaP = eta;
      for (var j = 1; j <= 3; j++){
        xiP -= beta[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
        etaP -= beta[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
      }
      var chi = Math.asin(Math.sin(xiP) / Math.cosh(etaP));
      var phi = chi;
      for (var k = 1; k <= 3; k++) phi += delta[k - 1] * Math.sin(2 * k * chi);
      var lam = TM.lon0 * RAD + Math.atan2(Math.sinh(etaP), Math.cos(xiP));
      return {lat: phi / RAD, lon: lam / RAD};
    }

    return {
      // WGS 84 degrees -> Kandawala grid metres
      wgs84ToKandawala: function(lat, lon){
        var k = datum(lat, lon, WGS, EVR, -1);
        return kandawalaGrid(k.lat, k.lon);
      },
      // Kandawala grid metres -> WGS 84 degrees
      kandawalaToWgs84: function(e, nn){
        var k = kandawalaGeo(e, nn);
        var w = datum(k.lat, k.lon, EVR, WGS, 1);
        return {lat: w.lat, lon: w.lon};
      },
      inSriLanka: function(lat, lon){ return lat >= 5.5 && lat <= 10.2 && lon >= 79.3 && lon <= 82.2; }
    };
  })();

  /* ---------------- form binding ---------------- */
  var formFields = {
    f_siteName:"siteName", f_clientName:"clientName", f_projectOffice:"projectOffice", f_district:"district", f_dsDivision:"dsDivision",
    f_lat:"lat", f_lng:"lng", f_kandE:"kandE", f_kandN:"kandN", f_date:"date",
    f_vesNo:"vesNo", f_operator:"operator", f_array:"array", f_remarks:"remarks"
  };
  function fillFormFromState(){
    ensureChartId(current);
    if (!current.attachments) current.attachments = [];
    refreshOptionLists();
    Object.keys(formFields).forEach(function(elId){
      $(elId).value = current[formFields[elId]] || "";
    });
    $("f_chartId").value = current.chartId;
    renderReadingsTable();
    renderChart();
    renderAttachments();
  }
  Object.keys(formFields).forEach(function(elId){
    $(elId).addEventListener("input", function(){
      current[formFields[elId]] = $(elId).value;
      current.updatedAt = Date.now();
      saveDraft();
    });
  });

  $("gpsBtn").addEventListener("click", function(){
    if (!navigator.geolocation){ toast("GPS not available on this device/browser"); return; }
    toast("Getting location…");
    navigator.geolocation.getCurrentPosition(function(pos){
      current.lat = pos.coords.latitude.toFixed(6);
      current.lng = pos.coords.longitude.toFixed(6);
      $("f_lat").value = current.lat;
      $("f_lng").value = current.lng;
      var k = Geo.wgs84ToKandawala(pos.coords.latitude, pos.coords.longitude);
      current.kandE = k.e.toFixed(1);
      current.kandN = k.n.toFixed(1);
      $("f_kandE").value = current.kandE;
      $("f_kandN").value = current.kandN;
      setCoordNote("GPS captured (WGS 84). Kandawala was generated from it — approximate.", false);
      saveDraft();
      toast("Location captured");
    }, function(err){
      toast("Could not get location: " + err.message);
    }, {enableHighAccuracy:true, timeout:12000});
  });

  /* ---------------- coordinate conversion buttons ---------------- */
  function setCoordNote(msg, isWarn){
    var box = $("coordNote");
    box.className = isWarn ? "note warn" : "note";
    box.textContent = msg;
  }
  function parseNum(v){
    var x = parseFloat(String(v == null ? "" : v).replace(/,/g, "").trim());
    return isNaN(x) ? null : x;
  }
  $("toKandBtn").addEventListener("click", function(){
    var lat = parseNum($("f_lat").value), lng = parseNum($("f_lng").value);
    if (lat === null || lng === null){ setCoordNote("Enter the WGS 84 latitude and longitude first.", true); return; }
    if (!Geo.inSriLanka(lat, lng)){ setCoordNote("These WGS 84 values are outside Sri Lanka. Check them: latitude first (about 6 to 10), then longitude (about 79.5 to 82).", true); return; }
    if ($("f_kandE").value.trim() && $("f_kandN").value.trim() && !confirm("Replace the Kandawala values already entered?")) return;
    var k = Geo.wgs84ToKandawala(lat, lng);
    current.kandE = k.e.toFixed(1); current.kandN = k.n.toFixed(1);
    $("f_kandE").value = current.kandE; $("f_kandN").value = current.kandN;
    current.updatedAt = Date.now(); saveDraft();
    setCoordNote("Kandawala generated from WGS 84. Approximate (about 20–35 m); use a surveyed value if you have one.", false);
  });
  $("toWgsBtn").addEventListener("click", function(){
    var e = parseNum($("f_kandE").value), n = parseNum($("f_kandN").value);
    if (e === null || n === null){ setCoordNote("Enter the Kandawala easting and northing first.", true); return; }
    var w = Geo.kandawalaToWgs84(e, n);
    if (!Geo.inSriLanka(w.lat, w.lon)){ setCoordNote("These Kandawala values fall outside Sri Lanka. Check that easting and northing are not swapped.", true); return; }
    if ($("f_lat").value.trim() && $("f_lng").value.trim() && !confirm("Replace the WGS 84 values already entered?")) return;
    current.lat = w.lat.toFixed(6); current.lng = w.lon.toFixed(6);
    $("f_lat").value = current.lat; $("f_lng").value = current.lng;
    current.updatedAt = Date.now(); saveDraft();
    setCoordNote("WGS 84 generated from Kandawala. Approximate (about 20–35 m); use a surveyed value if you have one.", false);
  });

  /* ---------------- project office / district / DS division options ---------------- */
  // Project office and DS Division suggestions are built from the surveys already saved on this device
  // (including ones pulled from the server), so a new name typed once is offered next time.
  function refreshOptionLists(){
    var all = loadSurveys().concat([current]);
    var dist = current.district || "";
    var offices = {}, divisions = {};
    all.forEach(function(s){
      if (s.projectOffice && s.projectOffice.trim()) offices[s.projectOffice.trim()] = true;
      if (s.dsDivision && s.dsDivision.trim() && (!dist || !s.district || s.district === dist)) divisions[s.dsDivision.trim()] = true;
    });
    function fill(id, map){
      var dl = $(id); dl.innerHTML = "";
      Object.keys(map).sort(function(a, b){ return a.localeCompare(b); }).forEach(function(v){
        var o = document.createElement("option"); o.value = v; dl.appendChild(o);
      });
    }
    fill("dl_projectOffice", offices);
    fill("dl_dsDivision", divisions);
    // a district saved from elsewhere that is not in the list is still shown
    var sel = $("f_district");
    if (current.district){
      var have = false;
      for (var i = 0; i < sel.options.length; i++) if (sel.options[i].value === current.district) have = true;
      if (!have){ var o = document.createElement("option"); o.value = current.district; o.textContent = current.district; sel.appendChild(o); }
    }
  }
  $("f_district").addEventListener("change", refreshOptionLists);

  /* ---------------- readings table ---------------- */
  function renderReadingsTable(){
    var body = $("readingsBody");
    body.innerHTML = "";
    var flags = computeQcFlags(current.readings);
    current.readings.forEach(function(r, i){
      var tr = document.createElement("tr");

      var tdIdx = document.createElement("td");
      tdIdx.className = "idx";
      tdIdx.textContent = (i+1);
      if (flags[i]) {
        var flag = document.createElement("span");
        flag.className = "qc-flag";
        flag.title = flags[i];
        flag.textContent = " ⚠";
        tdIdx.appendChild(flag);
      }
      tr.appendChild(tdIdx);

      ["ab2","mn2","rho"].forEach(function(key){
        var td = document.createElement("td");
        var inp = document.createElement("input");
        inp.type = "text";
        inp.inputMode = "decimal";
        inp.value = r[key];
        inp.placeholder = key==="mn2" ? "opt." : "";
        inp.addEventListener("input", function(){
          r[key] = inp.value;
          current.updatedAt = Date.now();
          saveDraft();
          renderChart();
          renderQcNote();
        });
        td.appendChild(inp);
        tr.appendChild(td);
      });

      var tdActions = document.createElement("td");
      tdActions.className = "rowactions";

      var upBtn = document.createElement("button");
      upBtn.type = "button";
      upBtn.innerHTML = "⬆";
      upBtn.title = "Insert row above";
      upBtn.addEventListener("click", function(){
        current.readings.splice(i, 0, emptyReading());
        saveDraft(); renderReadingsTable(); renderChart();
      });
      tdActions.appendChild(upBtn);

      var downBtn = document.createElement("button");
      downBtn.type = "button";
      downBtn.innerHTML = "⬇";
      downBtn.title = "Insert row below";
      downBtn.addEventListener("click", function(){
        current.readings.splice(i+1, 0, emptyReading());
        saveDraft(); renderReadingsTable(); renderChart();
      });
      tdActions.appendChild(downBtn);

      var rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "rm";
      rmBtn.innerHTML = "✕";
      rmBtn.title = "Remove row";
      rmBtn.addEventListener("click", function(){
        current.readings.splice(i,1);
        if (current.readings.length === 0) current.readings.push(emptyReading());
        saveDraft();
        renderReadingsTable();
        renderChart();
      });
      tdActions.appendChild(rmBtn);
      tr.appendChild(tdActions);

      body.appendChild(tr);
    });
    renderQcNote();
  }

  function computeQcFlags(readings){
    var flags = {};
    var parsed = readings.map(function(r){
      return {ab2: parseFloat(r.ab2), rho: parseFloat(r.rho), mn2: parseFloat(r.mn2)};
    });
    for (var i=0;i<parsed.length;i++){
      var p = parsed[i];
      if (p.ab2 && p.ab2 <= 0) flags[i] = "AB/2 must be greater than 0";
      if (p.rho !== "" && !isNaN(p.rho) && p.rho <= 0) flags[i] = "Resistivity must be greater than 0";
      var mnChanged = i>0 && !isNaN(p.mn2) && !isNaN(parsed[i-1].mn2) && p.mn2 !== parsed[i-1].mn2;  // a new MN/2 normally restarts with an overlapping AB/2
      if (i>0 && !mnChanged && !isNaN(p.ab2) && !isNaN(parsed[i-1].ab2) && p.ab2 <= parsed[i-1].ab2 && p.ab2 && parsed[i-1].ab2){
        flags[i] = "AB/2 should increase with each row";
      }
      if (i>0 && !isNaN(p.rho) && !isNaN(parsed[i-1].rho) && p.rho>0 && parsed[i-1].rho>0){
        var ratio = p.rho / parsed[i-1].rho;
        if (ratio > 4 || ratio < 0.25){
          flags[i] = flags[i] ? flags[i] + " · large jump in ρa vs previous point — check reading" :
            "Large jump in ρa vs previous point — check reading";
        }
      }
    }
    return flags;
  }
  function renderQcNote(){
    var flags = computeQcFlags(current.readings);
    var n = Object.keys(flags).length;
    var box = $("qcNote");
    if (n === 0){ box.innerHTML = ""; return; }
    box.innerHTML = "<div class='note warn'>" + n + " row(s) flagged for review — check the ⚠ marks in the table. This is a data-entry sanity check only, not a geological judgement.</div>";
  }

  $("addRowBtn").addEventListener("click", function(){
    current.readings.push(emptyReading());
    saveDraft(); renderReadingsTable(); renderChart();
  });
  $("add5RowBtn").addEventListener("click", function(){
    for (var i=0;i<5;i++) current.readings.push(emptyReading());
    saveDraft(); renderReadingsTable(); renderChart();
  });
  $("clearRowsBtn").addEventListener("click", function(){
    if (!confirm("Clear all readings in this survey?")) return;
    current.readings = [emptyReading(), emptyReading(), emptyReading(), emptyReading()];
    saveDraft(); renderReadingsTable(); renderChart();
  });

  /* ---------------- chart (custom log-log SVG) ---------------- */
  function validReadings(){
    return current.readings
      .map(function(r){ return {ab2: parseFloat(r.ab2), rho: parseFloat(r.rho), mn2: parseFloat(r.mn2)}; })
      .filter(function(r){ return !isNaN(r.ab2) && !isNaN(r.rho) && r.ab2>0 && r.rho>0; });
  }

  function buildChartSVG(readings, opts){
    opts = opts || {};
    var W = 640, H = 460;

    var isDark = (document.documentElement.getAttribute("data-theme") === "dark");
    var col = {
      grid: isDark ? "#2C3742" : "#D6D0BE",
      gridMajor: isDark ? "#44515C" : "#B9B196",
      axis: isDark ? "#B7BEC3" : "#50575C",
      point: isDark ? "#12191E" : "#F6F4EE",
      text: isDark ? "#EDEBE3" : "#1B1E1F"
    };
    // one colour + one marker shape per MN/2 group (shape keeps them apart on a black-and-white print)
    var palette = isDark
      ? ["#E3A34D", "#5FB4D6", "#8FC46A", "#C58BD8", "#E8707E", "#C9C27A"]
      : ["#C67B2E", "#1F6E8C", "#4C7F2A", "#8E4A9E", "#B23A48", "#8A7F1E"];

    if (readings.length < 2){
      return '<svg viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg">' +
        '<rect x="0" y="0" width="'+W+'" height="'+H+'" fill="none"/>' +
        '<text x="'+(W/2)+'" y="'+(H/2)+'" text-anchor="middle" font-family="sans-serif" font-size="14" fill="'+col.text+'">' +
        'Enter at least 2 valid readings (AB/2 &amp; ρa &gt; 0) to draw the curve</text></svg>';
    }

    // Split the readings into one curve per distinct MN/2 value.
    // Rows with no MN/2 form their own group (only when other rows do have one).
    var groups = [], byKey = {};
    readings.forEach(function(r){
      var hasMn = (typeof r.mn2 === "number" && !isNaN(r.mn2) && r.mn2 > 0);
      var key = hasMn ? String(r.mn2) : "none";
      if (!byKey[key]){ byKey[key] = {mn2: hasMn ? r.mn2 : null, pts: []}; groups.push(byKey[key]); }
      byKey[key].pts.push(r);
    });
    groups.sort(function(a, b){
      if (a.mn2 === null) return 1;
      if (b.mn2 === null) return -1;
      return a.mn2 - b.mn2;
    });
    groups.forEach(function(g){ g.pts.sort(function(a, b){ return a.ab2 - b.ab2; }); });
    var multi = groups.length > 1;

    var legendPerRow = 4;
    var legendRows = multi ? Math.ceil(groups.length / legendPerRow) : 0;
    var mL = 60, mR = 18, mT = 18 + legendRows * 20, mB = 44;
    var plotW = W - mL - mR, plotH = H - mT - mB;

    var xs = readings.map(function(r){return r.ab2;});
    var ys = readings.map(function(r){return r.rho;});
    var xMinE = Math.floor(Math.log10(Math.min.apply(null, xs)));
    var xMaxE = Math.ceil(Math.log10(Math.max.apply(null, xs)));
    if (xMinE === xMaxE) xMaxE = xMinE + 1;
    var yMinE = Math.floor(Math.log10(Math.min.apply(null, ys)));
    var yMaxE = Math.ceil(Math.log10(Math.max.apply(null, ys)));
    if (yMinE === yMaxE) yMaxE = yMinE + 1;

    function xPix(v){ return mL + (Math.log10(v) - xMinE) / (xMaxE - xMinE) * plotW; }
    function yPix(v){ return mT + plotH - (Math.log10(v) - yMinE) / (yMaxE - yMinE) * plotH; }

    function decadeLabel(e){
      var v = Math.pow(10, e);
      if (v >= 1) return v.toLocaleString();
      return v.toString();
    }
    function fmtMn(v){ return String(Math.round(v * 1000) / 1000); }

    // marker shapes: 0 circle, 1 square, 2 triangle, 3 diamond, 4+ circle again
    function marker(shape, cx, cy, color){
      var st = ' fill="'+col.point+'" stroke="'+color+'" stroke-width="2"';
      cx = Math.round(cx * 10) / 10; cy = Math.round(cy * 10) / 10;
      if (shape === 1) return '<rect x="'+(cx-3.8)+'" y="'+(cy-3.8)+'" width="7.6" height="7.6"'+st+'/>';
      if (shape === 2) return '<polygon points="'+cx+','+(cy-5)+' '+(cx+4.8)+','+(cy+3.6)+' '+(cx-4.8)+','+(cy+3.6)+'"'+st+' stroke-linejoin="round"/>';
      if (shape === 3) return '<polygon points="'+cx+','+(cy-5.2)+' '+(cx+5.2)+','+cy+' '+cx+','+(cy+5.2)+' '+(cx-5.2)+','+cy+'"'+st+' stroke-linejoin="round"/>';
      return '<circle cx="'+cx+'" cy="'+cy+'" r="4"'+st+'/>';
    }

    var svg = [];
    svg.push('<svg viewBox="0 0 '+W+' '+H+'" xmlns="http://www.w3.org/2000/svg" font-family="'+ '-apple-system,Segoe UI,Roboto,Arial,sans-serif' +'">');
    svg.push('<rect x="0" y="0" width="'+W+'" height="'+H+'" fill="none"/>');

    // minor + major gridlines, X
    for (var e = xMinE; e <= xMaxE; e++){
      var xMaj = xPix(Math.pow(10,e));
      svg.push('<line x1="'+xMaj+'" y1="'+mT+'" x2="'+xMaj+'" y2="'+(mT+plotH)+'" stroke="'+col.gridMajor+'" stroke-width="1"/>');
      svg.push('<text x="'+xMaj+'" y="'+(mT+plotH+16)+'" text-anchor="middle" font-size="10.5" fill="'+col.axis+'">'+decadeLabel(e)+'</text>');
      if (e < xMaxE){
        for (var m=2; m<=9; m++){
          var v = m * Math.pow(10,e);
          var xp = xPix(v);
          if (xp <= mL+plotW) svg.push('<line x1="'+xp+'" y1="'+mT+'" x2="'+xp+'" y2="'+(mT+plotH)+'" stroke="'+col.grid+'" stroke-width="0.6"/>');
        }
      }
    }
    // minor + major gridlines, Y
    for (var ey = yMinE; ey <= yMaxE; ey++){
      var yMaj = yPix(Math.pow(10,ey));
      svg.push('<line x1="'+mL+'" y1="'+yMaj+'" x2="'+(mL+plotW)+'" y2="'+yMaj+'" stroke="'+col.gridMajor+'" stroke-width="1"/>');
      svg.push('<text x="'+(mL-6)+'" y="'+(yMaj+3.5)+'" text-anchor="end" font-size="10.5" fill="'+col.axis+'">'+decadeLabel(ey)+'</text>');
      if (ey < yMaxE){
        for (var my=2; my<=9; my++){
          var vy = my * Math.pow(10,ey);
          var yp = yPix(vy);
          if (yp >= mT) svg.push('<line x1="'+mL+'" y1="'+yp+'" x2="'+(mL+plotW)+'" y2="'+yp+'" stroke="'+col.grid+'" stroke-width="0.6"/>');
        }
      }
    }

    // axes border
    svg.push('<rect x="'+mL+'" y="'+mT+'" width="'+plotW+'" height="'+plotH+'" fill="none" stroke="'+col.axis+'" stroke-width="1.1"/>');

    // axis titles
    svg.push('<text x="'+(mL+plotW/2)+'" y="'+(H-6)+'" text-anchor="middle" font-size="11.5" fill="'+col.text+'" font-weight="600">AB/2 (m)</text>');
    svg.push('<text x="14" y="'+(mT+plotH/2)+'" text-anchor="middle" font-size="11.5" fill="'+col.text+'" font-weight="600" transform="rotate(-90 14 '+(mT+plotH/2)+')">Apparent resistivity ρa (Ω·m)</text>');

    // one curve per MN/2 group, all on the same axes
    groups.forEach(function(g, gi){
      var color = palette[gi % palette.length];
      var shape = gi % 4;
      if (g.pts.length > 1){
        var pts = g.pts.map(function(r){ return xPix(r.ab2) + "," + yPix(r.rho); }).join(" ");
        svg.push('<polyline points="'+pts+'" fill="none" stroke="'+color+'" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>');
      }
      g.pts.forEach(function(r){ svg.push(marker(shape, xPix(r.ab2), yPix(r.rho), color)); });
    });

    // legend (only when there is more than one curve)
    if (multi){
      var colW = Math.floor(plotW / legendPerRow);
      groups.forEach(function(g, gi){
        var lx = mL + (gi % legendPerRow) * colW;
        var ly = 14 + Math.floor(gi / legendPerRow) * 20;
        var color = palette[gi % palette.length];
        svg.push('<line x1="'+lx+'" y1="'+ly+'" x2="'+(lx+22)+'" y2="'+ly+'" stroke="'+color+'" stroke-width="2.2" stroke-linecap="round"/>');
        svg.push(marker(gi % 4, lx + 11, ly, color));
        var label = g.mn2 === null ? "MN/2 not entered" : "MN/2 = " + fmtMn(g.mn2) + " m";
        svg.push('<text x="'+(lx+29)+'" y="'+(ly+4)+'" font-size="11" fill="'+col.text+'">'+label+'</text>');
      });
    }

    svg.push('</svg>');
    return svg.join("");
  }

  function renderChart(){
    var readings = validReadings();
    $("chartHost").innerHTML = buildChartSVG(readings);
  }

  /* ---------------- attachments (photos & files) ---------------- */
  function fmtBytes(n){
    if (n < 1024) return n + " B";
    if (n < 1024*1024) return (n/1024).toFixed(0) + " KB";
    return (n/(1024*1024)).toFixed(1) + " MB";
  }

  function readAsDataURL(file){
    return new Promise(function(resolve, reject){
      var r = new FileReader();
      r.onload = function(){ resolve(r.result); };
      r.onerror = function(){ reject(new Error("Could not read " + file.name)); };
      r.readAsDataURL(file);
    });
  }

  // Downscale + re-compress images before storing, so a handful of phone
  // photos don't blow through the browser's local-storage quota.
  function compressImageDataUrl(dataUrl, maxDim, quality){
    return new Promise(function(resolve, reject){
      var img = new Image();
      img.onload = function(){
        var w = img.width, h = img.height;
        var scale = Math.min(1, maxDim / Math.max(w, h));
        var cw = Math.max(1, Math.round(w * scale));
        var ch = Math.max(1, Math.round(h * scale));
        var canvas = document.createElement("canvas");
        canvas.width = cw; canvas.height = ch;
        var ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, cw, ch);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.onerror = function(){ reject(new Error("Could not process image")); };
      img.src = dataUrl;
    });
  }

  function processFile(file){
    var isImage = file.type.indexOf("image/") === 0;
    return readAsDataURL(file).then(function(raw){
      if (isImage){
        return compressImageDataUrl(raw, 1280, 0.72).catch(function(){ return raw; });
      }
      return raw;
    }).then(function(dataUrl){
      return {
        id: uid(),
        name: file.name,
        kind: isImage ? "image" : "file",
        mime: file.type || "",
        size: file.size,
        dataUrl: dataUrl,
        includeInReport: false,
        addedAt: Date.now()
      };
    });
  }

  function fileIconFor(att){
    if (att.kind === "image") return "";
    var m = (att.mime||"").toLowerCase();
    if (m.indexOf("pdf") >= 0) return "📄";
    if (m.indexOf("word") >= 0 || att.name.match(/\.docx?$/i)) return "📝";
    if (m.indexOf("sheet") >= 0 || att.name.match(/\.xlsx?$/i)) return "📊";
    return "📎";
  }

  function renderAttachments(){
    var host = $("attachmentsList");
    var list = current.attachments || [];
    host.innerHTML = "";
    list.forEach(function(att){
      var row = document.createElement("div");
      row.className = "attach-item";

      var thumb;
      if (att.kind === "image"){
        thumb = document.createElement("img");
        thumb.className = "thumb";
        thumb.src = att.dataUrl;
        thumb.alt = att.name;
      } else {
        thumb = document.createElement("div");
        thumb.className = "thumb";
        thumb.textContent = fileIconFor(att);
      }
      row.appendChild(thumb);

      var info = document.createElement("div");
      info.className = "info";
      var fname = document.createElement("div");
      fname.className = "fname";
      fname.textContent = att.name;
      var fmeta = document.createElement("div");
      fmeta.className = "fmeta";
      fmeta.innerHTML = '<span class="up-badge">Uploaded ✓</span> · ' + fmtBytes(att.size);
      info.appendChild(fname);
      info.appendChild(fmeta);
      row.appendChild(info);

      var controls = document.createElement("div");
      controls.className = "controls";

      var incLabel = document.createElement("label");
      incLabel.className = "inc";
      var incBox = document.createElement("input");
      incBox.type = "checkbox";
      incBox.checked = !!att.includeInReport;
      incBox.addEventListener("change", function(){
        att.includeInReport = incBox.checked;
        current.updatedAt = Date.now();
        saveDraft();
      });
      incLabel.appendChild(incBox);
      incLabel.appendChild(document.createTextNode("Include in report"));
      controls.appendChild(incLabel);

      var rmBtn = document.createElement("button");
      rmBtn.type = "button";
      rmBtn.className = "rmfile";
      rmBtn.innerHTML = "✕ remove";
      rmBtn.addEventListener("click", function(){
        current.attachments = current.attachments.filter(function(a){ return a.id !== att.id; });
        current.updatedAt = Date.now();
        saveDraft();
        renderAttachments();
      });
      controls.appendChild(rmBtn);

      row.appendChild(controls);
      host.appendChild(row);
    });

    var note = $("attachStorageNote");
    if (list.length === 0){
      note.textContent = "No files attached yet.";
    } else {
      var totalBytes = list.reduce(function(sum,a){ return sum + (a.size||0); }, 0);
      var inReport = list.filter(function(a){ return a.includeInReport; }).length;
      note.textContent = list.length + " file(s) attached (" + fmtBytes(totalBytes) + " total) — " +
        inReport + " selected for the report.";
    }
  }

  $("fileUploadInput").addEventListener("change", function(e){
    var files = Array.prototype.slice.call(e.target.files || []);
    // Photos are shrunk automatically, but PDFs/Word/Excel files are stored as-is.
    // Keep those small so a survey stays under the server's size limit.
    var MAX_OTHER_BYTES = 1.5 * 1024 * 1024;
    var tooBig = files.filter(function(f){ return f.type.indexOf("image/") !== 0 && f.size > MAX_OTHER_BYTES; });
    if (tooBig.length){
      toast(tooBig[0].name + " is over 1.5 MB — PDFs/documents must be smaller (photos are fine)");
      files = files.filter(function(f){ return tooBig.indexOf(f) < 0; });
    }
    if (!files.length){ $("fileUploadInput").value = ""; return; }
    toast("Uploading " + files.length + " file(s)…");
    Promise.all(files.map(processFile)).then(function(newAtts){
      if (!current.attachments) current.attachments = [];
      var prev = current.attachments.slice();
      current.attachments = current.attachments.concat(newAtts);
      current.updatedAt = Date.now();
      var ok = saveDraft();
      if (!ok){
        current.attachments = prev;
        toast("Not enough storage for these files — try fewer/smaller files, or export & clear old surveys first");
      } else {
        toast(newAtts.length + " file(s) uploaded");
      }
      renderAttachments();
      $("fileUploadInput").value = "";
    }).catch(function(err){
      toast("Upload failed: " + err.message);
      $("fileUploadInput").value = "";
    });
  });

  /* ---------------- save / load survey ---------------- */
  $("saveSurveyBtn").addEventListener("click", function(){
    if (!current.siteName){ toast("Add a site name before saving"); return; }
    var list = loadSurveys();
    var idx = list.findIndex(function(s){ return s.id === current.id; });
    current.updatedAt = Date.now();
    if (idx >= 0) list[idx] = JSON.parse(JSON.stringify(current));
    else list.unshift(JSON.parse(JSON.stringify(current)));
    var ok = saveSurveys(list);
    if (!ok){
      toast("⚠ Could not save — storage is full. Remove a photo/file or export & clear old surveys, then try again.");
      return;
    }
    toast("Survey saved");
    var syncSettings = loadSyncSettings();
    if (syncSettings.baseUrl){
      if (!syncSettings.apiKey){
        toast("Saved on this device only — enter the API key in Tools → Server sync to share it with the team");
        return;
      }
      pushSurvey(current).then(function(){
        var s = loadSyncSettings(); s.lastSync = Date.now(); saveSyncSettings(s);
        renderLastSyncNote();
        toast("Saved locally and synced to server");
      }).catch(function(err){
        var msg = (err && err.message) || "unknown error";
        if (err && err.offline){
          toast("Saved on this device — no connection. Sync later from the Tools tab.");
        } else {
          toast("Saved on this device only — server said: " + msg);
        }
      });
    }
  });

  $("newSurveyBtn").addEventListener("click", function(){
    if (!confirm("Start a new blank survey? Unsaved changes to the current one will be lost.")) return;
    current = {
      id: uid(), siteName:"", clientName:"", chartId: generateChartId(), projectOffice:"", district:"", dsDivision:"", lat:"", lng:"", kandE:"", kandN:"", date: todayISO(), vesNo:"",
      operator:"", array:"Schlumberger", remarks:"",
      readings: [emptyReading(), emptyReading(), emptyReading(), emptyReading()],
      attachments: [],
      createdAt: Date.now(), updatedAt: Date.now()
    };
    saveDraft();
    fillFormFromState();
    toast("New survey started");
  });

  /* ---------------- saved list ---------------- */
  function renderSavedList(){
    var list = loadSurveys();
    var q = ($("searchSaved").value || "").toLowerCase();
    if (q){
      list = list.filter(function(s){
        return (s.siteName||"").toLowerCase().indexOf(q)>=0 ||
               (s.clientName||"").toLowerCase().indexOf(q)>=0 ||
               (s.district||"").toLowerCase().indexOf(q)>=0 ||
               (s.dsDivision||"").toLowerCase().indexOf(q)>=0 ||
               (s.projectOffice||"").toLowerCase().indexOf(q)>=0 ||
               (s.chartId||"").toLowerCase().indexOf(q)>=0 ||
               (s.vesNo||"").toLowerCase().indexOf(q)>=0 ||
               (s.date||"").toLowerCase().indexOf(q)>=0;
      });
    }
    var host = $("savedList");
    host.innerHTML = "";
    if (list.length === 0){
      host.innerHTML = '<div class="empty">No saved surveys yet.<br>Fill the Survey tab and tap "Save survey".</div>';
      return;
    }
    list.forEach(function(s){
      var el = document.createElement("div");
      el.className = "savecard";
      var validCount = s.readings.filter(function(r){ return r.ab2!=="" && r.rho!==""; }).length;
      el.innerHTML =
        '<div class="top">' +
          '<div><div class="site">'+escapeHtml(s.siteName||"Untitled site")+'</div>' +
          '<div class="meta">'+escapeHtml(s.chartId||"—")+' · '+escapeHtml(s.vesNo||"—")+' · '+escapeHtml(s.date||"")+' · '+validCount+' readings · '+escapeHtml(s.array||"")+'</div>' +
          (s.clientName ? '<div class="meta">Client: '+escapeHtml(s.clientName)+'</div>' : '') +
          ((s.district || s.dsDivision) ? '<div class="meta">'+escapeHtml([s.dsDivision, s.district].filter(Boolean).join(", "))+'</div>' : '') + '</div>' +
          '<span class="badge muted">'+new Date(s.updatedAt).toLocaleDateString()+'</span>' +
        '</div>' +
        '<div class="actions">' +
          '<button class="btn secondary small" data-act="load">Open</button>' +
          '<button class="btn secondary small" data-act="report">Report</button>' +
          '<button class="btn ghost small" data-act="dup">Duplicate</button>' +
          '<button class="btn ghost small" data-act="csv">CSV</button>' +
          '<button class="btn ghost small" data-act="txt">Text file</button>' +
          '<button class="btn danger small" data-act="del">Delete</button>' +
        '</div>';
      el.querySelector('[data-act="load"]').addEventListener("click", function(){
        current = JSON.parse(JSON.stringify(s));
        saveDraft();
        fillFormFromState();
        document.querySelector('.tabbtn[data-tab="survey"]').click();
        toast("Survey loaded");
      });
      el.querySelector('[data-act="report"]').addEventListener("click", function(){
        // load this saved survey and jump straight to its printable report
        current = JSON.parse(JSON.stringify(s));
        if (!current.attachments) current.attachments = [];
        saveDraft();
        fillFormFromState();
        document.querySelector('.tabbtn[data-tab="report"]').click();
        toast("Report for " + (s.chartId || s.siteName || "survey"));
      });
      el.querySelector('[data-act="dup"]').addEventListener("click", function(){
        var copy = JSON.parse(JSON.stringify(s));
        copy.id = uid();
        copy.chartId = generateChartId();
        copy.siteName = copy.siteName + " (copy)";
        copy.createdAt = Date.now(); copy.updatedAt = Date.now();
        var l = loadSurveys(); l.unshift(copy); saveSurveys(l);
        renderSavedList();
        toast("Duplicated");
      });
      el.querySelector('[data-act="csv"]').addEventListener("click", function(){
        downloadCsv(s);
      });
      el.querySelector('[data-act="txt"]').addEventListener("click", function(){
        downloadTxt(s);
      });
      el.querySelector('[data-act="del"]').addEventListener("click", function(){
        if (!confirm("Delete this survey? This cannot be undone.")) return;
        var l = loadSurveys().filter(function(x){ return x.id !== s.id; });
        saveSurveys(l);
        renderSavedList();
        toast("Deleted");
      });
      host.appendChild(el);
    });
  }
  $("searchSaved").addEventListener("input", renderSavedList);

  function escapeHtml(str){
    return String(str).replace(/[&<>"']/g, function(c){
      return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];
    });
  }

  /* ---------------- CSV export/import ---------------- */
  function downloadBlob(content, filename, type){
    var blob = new Blob([content], {type: type});
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click();
    setTimeout(function(){ document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
  }
  function downloadCsv(survey){
    var lines = ["AB/2 (m),MN/2 (m),Apparent Resistivity (ohm-m)"];
    survey.readings.forEach(function(r){
      if (r.ab2==="" && r.rho==="") return;
      lines.push([r.ab2, r.mn2, r.rho].join(","));
    });
    var fname = ((survey.vesNo||survey.siteName||"ves_survey").replace(/[^a-z0-9\-_]+/gi,"_")) + ".csv";
    downloadBlob(lines.join("\n"), fname, "text/csv");
    toast("CSV exported");
  }
  $("exportCsvBtn").addEventListener("click", function(){ downloadCsv(current); });

  function surveyToText(survey){
    var lines = [];
    lines.push("VERTICAL ELECTRICAL SOUNDING - FIELD DATA");
    lines.push("=".repeat(42));
    lines.push("Chart / VES ID  : " + (survey.chartId || "—"));
    lines.push("VES / Station No: " + (survey.vesNo || "—"));
    lines.push("Site / location : " + (survey.siteName || "—"));
    lines.push("Client          : " + (survey.clientName || "—"));
    lines.push("Project office  : " + (survey.projectOffice || "—"));
    lines.push("District        : " + (survey.district || "—"));
    lines.push("DS Division     : " + (survey.dsDivision || "—"));
    lines.push("Date            : " + (survey.date || "—"));
    lines.push("Electrode array : " + (survey.array || "—"));
    lines.push("WGS 84 (lat,lng): " + ((survey.lat && survey.lng) ? (survey.lat + ", " + survey.lng) : "—"));
    lines.push("Kandawala (E,N) : " + ((survey.kandE && survey.kandN) ? (survey.kandE + ", " + survey.kandN) : "—"));
    lines.push("Recorded by     : " + (survey.operator || "—"));
    if (survey.remarks) lines.push("Remarks         : " + survey.remarks);
    lines.push("");
    lines.push("AB/2 (m)\tMN/2 (m)\tApparent Resistivity (ohm-m)");
    lines.push("-".repeat(42));
    survey.readings.forEach(function(r){
      if (r.ab2==="" && r.rho==="") return;
      lines.push([r.ab2, (r.mn2||""), r.rho].join("\t"));
    });
    return lines.join("\n") + "\n";
  }
  function downloadTxt(survey){
    var fname = ((survey.chartId||survey.vesNo||survey.siteName||"ves_survey").replace(/[^a-z0-9\-_]+/gi,"_")) + ".txt";
    downloadBlob(surveyToText(survey), fname, "text/plain");
    toast("Text file saved");
  }
  $("saveTxtBtn").addEventListener("click", function(){ downloadTxt(current); });

  $("exportJsonAllBtn").addEventListener("click", function(){
    var list = loadSurveys();
    downloadBlob(JSON.stringify({exportedAt:new Date().toISOString(), surveys:list}, null, 2),
      "ves_surveys_backup_" + todayISO() + ".json", "application/json");
    toast("Backup exported");
  });

  $("jsonImportFile").addEventListener("change", function(e){
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function(){
      try{
        var data = JSON.parse(reader.result);
        var incoming = data.surveys || data;
        if (!Array.isArray(incoming)) throw new Error("bad format");
        var list = loadSurveys();
        incoming.forEach(function(s){
          if (!s.id || list.some(function(x){ return x.id === s.id; })) s.id = uid();
          list.unshift(s);
        });
        saveSurveys(list);
        renderSavedList();
        toast("Imported " + incoming.length + " survey(s)");
      }catch(err){
        toast("Could not read that file as a VES backup");
      }
      $("jsonImportFile").value = "";
    };
    reader.readAsText(file);
  });

  $("importPasteBtn").addEventListener("click", function(){
    var raw = $("csvPaste").value.trim();
    if (!raw){ toast("Paste some AB/2, ρa pairs first"); return; }
    var lines = raw.split(/\r?\n/).filter(Boolean);
    var added = 0;
    lines.forEach(function(line){
      var parts = line.split(/[,;\t]+|\s{2,}|\s+/).filter(Boolean);
      if (parts.length < 2) return;
      var ab2 = parseFloat(parts[0]);
      var rho = parseFloat(parts[parts.length-1]);
      var mn2 = parts.length >= 3 ? parts[1] : "";
      if (isNaN(ab2) || isNaN(rho)) return;
      current.readings.push({id: uid(), ab2: String(ab2), mn2: mn2, rho: String(rho)});
      added++;
    });
    if (added){
      current.readings = current.readings.filter(function(r){ return r.ab2!=="" || r.rho!==""; });
      saveDraft();
      renderReadingsTable();
      renderChart();
      $("csvPaste").value = "";
      toast(added + " reading(s) imported");
      document.querySelector('.tabbtn[data-tab="survey"]').click();
    } else {
      toast("Could not parse any valid rows");
    }
  });

  /* ---------------- raw reading calculator ---------------- */
  $("c_array").addEventListener("change", function(){
    var isW = $("c_array").value === "Wenner";
    $("c_mn2wrap").style.display = isW ? "none" : "block";
    $("c_awrap").style.display = isW ? "block" : "none";
  });
  $("calcBtn").addEventListener("click", function(){
    var arr = $("c_array").value;
    var I = parseFloat($("c_i").value);
    var V = parseFloat($("c_v").value);
    var box = $("calcResult");
    if (isNaN(I) || isNaN(V) || I===0){
      box.style.display = "block";
      box.className = "note warn";
      box.textContent = "Enter valid current and voltage values.";
      return;
    }
    var K, rho, detail;
    if (arr === "Wenner"){
      var a = parseFloat($("c_a").value);
      if (isNaN(a) || a<=0){ box.style.display="block"; box.className="note warn"; box.textContent="Enter electrode spacing a."; return; }
      K = 2 * Math.PI * a;
      detail = "K = 2πa = " + fmtNum(K);
    } else {
      var AB2 = parseFloat($("c_ab2").value);
      var MN2 = parseFloat($("c_mn2").value);
      if (isNaN(AB2) || isNaN(MN2) || MN2<=0 || AB2<=MN2){
        box.style.display="block"; box.className="note warn";
        box.textContent = "Enter AB/2 and MN/2 with AB/2 > MN/2 > 0.";
        return;
      }
      K = Math.PI * (AB2*AB2 - MN2*MN2) / (2*MN2);
      detail = "K = π[(AB/2)²−(MN/2)²]/MN = " + fmtNum(K);
    }
    // I in mA, V in mV -> ratio V/I is same in mV/mA as V/A (ohms)
    rho = K * (V / I);
    box.style.display = "block";
    box.className = "note";
    box.innerHTML = detail + "<br><strong>ρa ≈ " + fmtNum(rho) + " Ω·m</strong>";
  });

  /* ---------------- profile ---------------- */
  function fillProfileForm(){
    var p = loadProfile();
    $("p_org").value = p.org || "";
    $("p_office").value = p.office || "";
    $("p_contact").value = p.contact || "";
    if (p.logo){
      $("profileLogoPreview").src = p.logo;
      $("hdrLogo").src = p.logo;
      $("hdrLogo").style.display = "block";
    }
    $("hdrOrg").textContent = p.org || "National Water Supply & Drainage Board — Sri Lanka";
  }
  $("logoInput").addEventListener("change", function(e){
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function(){
      $("profileLogoPreview").src = reader.result;
    };
    reader.readAsDataURL(file);
  });
  $("saveProfileBtn").addEventListener("click", function(){
    var p = {
      org: $("p_org").value, office: $("p_office").value,
      contact: $("p_contact").value, logo: $("profileLogoPreview").src && $("profileLogoPreview").src.indexOf("data:")===0 ? $("profileLogoPreview").src : (loadProfile().logo || "")
    };
    saveProfile(p);
    fillProfileForm();
    toast("Profile saved");
  });

  /* ---------------- sync UI wiring ---------------- */
  function fillSyncForm(){
    var s = loadSyncSettings();
    $("s_baseUrl").value = s.baseUrl || "";
    $("s_apiKey").value = s.apiKey || "";
    $("deviceIdDisplay").textContent = getDeviceId();
    renderLastSyncNote();
  }
  $("saveSyncBtn").addEventListener("click", function(){
    saveSyncSettings({
      baseUrl: $("s_baseUrl").value.trim(),
      apiKey: $("s_apiKey").value.trim(),
      lastSync: loadSyncSettings().lastSync || 0
    });
    renderLastSyncNote();
    toast($("s_apiKey").value.trim() ? "Connection settings saved" : "Saved — but the API key is empty. Paste the key, then tap Save connection again.");
  });
  $("testSyncBtn").addEventListener("click", function(){
    var box = $("syncStatus");
    box.style.display = "block";
    box.className = "note";
    box.textContent = "Checking…";
    var s = loadSyncSettings();
    if (!s.baseUrl){ box.className = "note warn"; box.textContent = "Enter a server URL first."; return; }
    var base = s.baseUrl.replace(/\/+$/,"");
    fetch(base + "/api/health").then(function(r){ return r.json(); }).then(function(){
      return apiFetch("/api/surveys", {method:"GET"});
    }).then(function(rows){
      box.className = "note";
      box.textContent = "Connected. Server has " + rows.length + " survey(s). API key OK.";
    }).catch(function(err){
      box.className = "note warn";
      box.textContent = "Could not connect: " + err.message;
    });
  });
  $("pushAllBtn").addEventListener("click", function(){
    if (!loadSyncSettings().baseUrl){ toast("Save a server URL first"); return; }
    pushAllLocal();
  });
  $("pullAllBtn").addEventListener("click", function(){
    if (!loadSyncSettings().baseUrl){ toast("Save a server URL first"); return; }
    toast("Pulling from server…");
    pullAll().then(function(merged){
      renderSavedList();
      toast("Synced. " + merged.length + " survey(s) locally.");
    }).catch(function(err){
      toast("Pull failed: " + err.message);
    });
  });

  /* ---------------- report ---------------- */
  function renderReport(){
    var p = loadProfile();
    var readings = current.readings.filter(function(r){ return r.ab2!=="" || r.rho!==""; });
    var chartSvg = buildChartSVG(validReadings());
    var rows = readings.map(function(r,i){
      return "<tr><td>"+(i+1)+"</td><td>"+escapeHtml(r.ab2)+"</td><td>"+escapeHtml(r.mn2||"—")+"</td><td>"+escapeHtml(r.rho)+"</td></tr>";
    }).join("");

    var reportAtts = (current.attachments || []).filter(function(a){ return a.includeInReport; });
    var reportImages = reportAtts.filter(function(a){ return a.kind === "image"; });
    var reportOtherFiles = reportAtts.filter(function(a){ return a.kind !== "image"; });
    var attachmentsHtml = "";
    if (reportImages.length || reportOtherFiles.length){
      attachmentsHtml += '<div class="report-attachments"><h3 style="font-size:12.5px;margin:0 0 4px;">Attachments</h3>';
      if (reportImages.length){
        attachmentsHtml += '<div class="rgrid">';
        reportImages.forEach(function(a){
          attachmentsHtml += '<div><img src="'+a.dataUrl+'"><div class="cap">'+escapeHtml(a.name)+'</div></div>';
        });
        attachmentsHtml += '</div>';
      }
      if (reportOtherFiles.length){
        attachmentsHtml += '<ul style="font-size:11.5px;margin:8px 0 0;padding-left:18px;">' +
          reportOtherFiles.map(function(a){ return '<li>'+escapeHtml(a.name)+' (see saved copy — attached file, not shown inline)</li>'; }).join("") +
          '</ul>';
      }
      attachmentsHtml += '</div>';
    }

    var html =
      '<div class="rl-header">' +
        (p.logo ? '<img src="'+p.logo+'">' : '') +
        '<div><div class="rl-org">'+escapeHtml(p.org||"National Water Supply & Drainage Board — Sri Lanka")+'</div>' +
        '<h1>Vertical Electrical Sounding — Field Report</h1>' +
        '<div style="font-size:11px;color:#666;">Chart / VES ID: '+escapeHtml(current.chartId||"—")+'</div></div>' +
      '</div>' +
      '<div class="report-info-grid">' +
        infoCell("Site / location", current.siteName) +
        infoCell("Client", current.clientName) +
        infoCell("VES / station no.", current.vesNo) +
        infoCell("Chart / VES ID", current.chartId) +
        infoCell("Date", current.date) +
        infoCell("Electrode array", current.array) +
        infoCell("Project office", current.projectOffice) +
        infoCell("District", current.district) +
        infoCell("DS Division", current.dsDivision) +
        infoCell("WGS 84 (lat, lng)", (current.lat && current.lng) ? (current.lat+", "+current.lng) : "") +
        infoCell("Kandawala (E, N) m", (current.kandE && current.kandN) ? (current.kandE+", "+current.kandN) : "") +
        infoCell("Recorded by", current.operator) +
        infoCell("Regional / area office", p.office) +
        infoCell("Contact", p.contact) +
      '</div>' +
      (current.remarks ? '<p style="font-size:12.5px;"><strong>Field remarks:</strong> '+escapeHtml(current.remarks)+'</p>' : '') +
      '<div style="margin:12px 0;">' + chartSvg + '</div>' +
      '<table class="rtbl"><thead><tr><th>#</th><th>AB/2 (m)</th><th>MN/2 (m)</th><th>ρa (Ω·m)</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<p style="font-size:11px;color:#666;margin-top:8px;">Curve and table as recorded in the field. Interpretation of subsurface layering is to be carried out separately by a qualified hydrogeologist.</p>' +
      attachmentsHtml +
      '<div class="sig-row">' +
        '<div><div class="sig-line">Recorded by (name, date)</div></div>' +
        '<div><div class="sig-line">Checked by (name, date)</div></div>' +
      '</div>';
    $("reportPage").innerHTML = html;
  }
  function infoCell(label, val){
    return '<div><span>'+escapeHtml(label)+'</span>'+escapeHtml(val || "—")+'</div>';
  }
  $("printBtn").addEventListener("click", function(){ window.print(); });

  /* ---------------- init ---------------- */
  var draft = loadDraft();
  if (draft) current = draft;
  $("f_date").value = current.date || todayISO();
  fillFormFromState();
  fillProfileForm();

  // If this page was opened via http(s) from the backend itself (rather than
  // as a local file), and no server is configured yet, assume "this same
  // server" — saves field staff from having to type the URL themselves.
  (function autoDetectServer(){
    var s = loadSyncSettings();
    if (!s.baseUrl && window.location.protocol.indexOf("http") === 0){
      s.baseUrl = window.location.origin;
      saveSyncSettings(s);
    }
  })();

  fillSyncForm();
  renderSavedList();

  // if a server is configured, quietly try to pull the latest data on startup
  if (loadSyncSettings().baseUrl){
    pullAll().then(function(){ renderSavedList(); }).catch(function(){ /* stay on local data if offline */ });
  }

  // re-render chart on theme change so colours match
  $("themeToggleBtn").addEventListener("click", function(){ renderChart(); });

  /* ---------------- offline support ---------------- */
  // Caches the app's own files so it still opens with zero signal after the
  // first visit. Only works when served over http(s) (e.g. from the backend) —
  // harmless no-op when opened as a local file, which already works offline
  // by nature of being a local file.
  if ("serviceWorker" in navigator && window.location.protocol.indexOf("http") === 0){
    window.addEventListener("load", function(){
      navigator.serviceWorker.register("service-worker.js").catch(function(){
        /* not available in this context (e.g. plain http without a proper host) — app still works */
      });
    });
  }

  function updateConnBadge(){
    var badge = $("connBadge");
    badge.style.display = navigator.onLine ? "none" : "inline-block";
  }
  window.addEventListener("online", updateConnBadge);
  window.addEventListener("offline", updateConnBadge);
  updateConnBadge();

})();
 
