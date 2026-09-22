/* 园林场地简易日照分析工具 — 内置日照模型
   模型:按城市纬度与节气太阳赤纬,10 分钟步长逐时计算太阳高度角/方位角;
   太阳方位角进入遮挡方位 ±60° 且建筑阴影长度 ≥ 场地距离时判为遮挡。 */

(function () {
  'use strict';

  /* ---------- 数据 ---------- */
  var CITIES = [
    ['哈尔滨', 45.8], ['长春', 43.9], ['沈阳', 41.8], ['北京', 39.9],
    ['天津', 39.1], ['石家庄', 38.0], ['太原', 37.9], ['济南', 36.7],
    ['青岛', 36.1], ['郑州', 34.7], ['西安', 34.3], ['南京', 32.1],
    ['合肥', 31.9], ['上海', 31.2], ['武汉', 30.6], ['成都', 30.6],
    ['杭州', 30.3], ['重庆', 29.6], ['长沙', 28.2], ['南昌', 28.7],
    ['福州', 26.1], ['昆明', 25.0], ['厦门', 24.5], ['广州', 23.1],
    ['南宁', 22.8], ['深圳', 22.5], ['海口', 20.0]
  ];
  var ORIENT_AZ = { '北': 0, '东北': 45, '东': 90, '东南': 135, '南': 180, '西南': 225, '西': 270, '西北': 315 };
  var HALF_ANGLE = 60; // 遮挡建筑方位半角(连续面状建筑简化)
  var STEP = 1 / 6;    // 采样步长(小时)= 10 分钟

  var PLANTS = {
    full: {
      name: '全日照', cls: 'level-tag--full',
      rows: [
        ['乔木', '银杏、悬铃木、国槐、栾树、白蜡、合欢、樱花、广玉兰', '作主景树 / 庭荫树;落叶树种布置在场地西侧或南侧,夏遮荫、冬透光'],
        ['灌木', '月季、紫薇、木槿、石榴、连翘、榆叶梅、贴梗海棠', '宜群植成花篱与花境,花期集中于春夏季,需保证修剪通风'],
        ['地被草花', '结缕草 / 高羊茅草坪、向日葵、松果菊、金鸡菊、薰衣草、狼尾草等观赏草', '草坪可承担活动功能;草花组合成阳光花境,观赏期长、养护简便']
      ],
      extra: '搭配建议:全日照区内落叶乔木下形成的局部林下半阴区,可点缀玉簪、麦冬等耐阴地被,丰富竖向层次。',
      advice: '该场地光照充足,满足喜光植物生长需求,可优先布置老人儿童活动场地、阳光草坪与规则式花境;乔木庭荫建议布置在活动区西侧或南侧,兼顾夏日遮荫与冬日采光。'
    },
    half: {
      name: '半阴', cls: 'level-tag--half',
      rows: [
        ['乔木', '鸡爪槭、桂花、红枫、垂丝海棠、四照花', '作上层骨架,忌烈日西晒;红枫、鸡爪槭在半阴处叶色表现更佳'],
        ['灌木', '杜鹃、山茶、绣球、南天竹、含笑、栀子', '宜植于建筑东侧 / 林缘,花叶兼赏;绣球、杜鹃忌夏季暴晒'],
        ['地被草花', '玉簪、麦冬(沿阶草)、矾根、大吴风草、二月兰', '作林下耐阴地被,覆盖率高、养护粗放,替代草坪']
      ],
      extra: '搭配建议:日照达 4 小时以上的场地边缘区可点缀月季、松果菊等喜光草花;集中阴影核心区按阴生地被标准处理,避免过渡带露土。',
      advice: '该场地为半阴环境,宜布置安静休憩区与林下漫步空间;高频活动草坪需改用耐阴草种或硬质铺装,喜光花灌木向场地受光边缘集中。'
    },
    shade: {
      name: '阴生', cls: 'level-tag--shade',
      rows: [
        ['乔灌木', '八角金盘、洒金珊瑚(桃叶珊瑚)、十大功劳、熊掌木、阔叶箬竹', '以常绿为主,作背景与结构层,保持场地四季有绿'],
        ['地被草花', '玉簪、虎耳草、吉祥草、富贵草、肾蕨 / 铁线蕨、常春藤、络石、一叶兰', '替代草坪覆盖地表,耐阴性强、免修剪,形成低维护地被景观']
      ],
      extra: '搭配建议:若邻近存在半阴区,可在过渡带种植杜鹃、绣球、麦冬自然衔接;阴生核心区不建议留草坪,宜整体改为地被或硬质覆盖。',
      advice: '该场地直射光不足,不宜布置草坪与高频活动场地;建议改造为耐阴观赏绿地,以玉簪、蕨类、富贵草等地被覆盖,辅以硬质座凳形成林下静谧空间。'
    }
  };

  /* ---------- 工具函数 ---------- */
  function rad(d) { return d * Math.PI / 180; }
  function deg(r) { return r * 180 / Math.PI; }
  function cssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  }
  function fmtTime(h) {
    var hh = Math.floor(h), mm = Math.round((h - hh) * 60);
    if (mm === 60) { hh += 1; mm = 0; }
    return (hh < 10 ? '0' : '') + hh + ':' + (mm < 10 ? '0' : '') + mm;
  }
  function angDiff(a, b) {
    var d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  }

  /* ---------- 太阳位置 ----------
     输入:纬度 lat、赤纬 decl、时角 ha(度);返回高度角 alt 与方位角 az(自正北顺时针) */
  function solarPos(lat, decl, ha) {
    var phi = rad(lat), d = rad(decl), w = rad(ha);
    var sinAlt = Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.cos(w);
    var alt = deg(Math.asin(Math.max(-1, Math.min(1, sinAlt))));
    var az = deg(Math.atan2(Math.sin(w), Math.cos(w) * Math.sin(phi) - Math.tan(d) * Math.cos(phi))) + 180;
    if (az < 0) az += 360;
    if (az >= 360) az -= 360;
    return { alt: alt, az: az };
  }

  /* ---------- 主计算 ---------- */
  function compute(lat, decl, orient, H, D) {
    var phi = rad(lat), d = rad(decl);
    var cosW0 = Math.max(-1, Math.min(1, -Math.tan(phi) * Math.tan(d)));
    var w0 = deg(Math.acos(cosW0));
    var sunrise = 12 - w0 / 15, sunset = 12 + w0 / 15;
    var dayLen = sunset - sunrise;
    var noonAlt = 90 - Math.abs(lat - decl);
    var noonShadow = H / Math.tan(rad(noonAlt));
    var orientAz = orient === 'none' ? null : ORIENT_AZ[orient];

    var samples = [];
    for (var t = sunrise; t <= sunset + 1e-9; t += STEP) {
      var p = solarPos(lat, decl, (t - 12) * 15);
      if (p.alt <= 0) continue;
      var shadow = H / Math.tan(rad(p.alt));
      var shaded = orientAz !== null &&
        angDiff(p.az, orientAz) <= HALF_ANGLE &&
        shadow >= D;
      samples.push({ t: t, alt: p.alt, az: p.az, sunlit: !shaded });
    }
    var sunCount = 0, i;
    for (i = 0; i < samples.length; i++) if (samples[i].sunlit) sunCount++;
    var sunHours = sunCount * STEP;

    // 连续日照时段
    var segments = [], start = null;
    for (i = 0; i < samples.length; i++) {
      if (samples[i].sunlit && start === null) start = samples[i].t;
      if (!samples[i].sunlit && start !== null) { segments.push([start, samples[i].t]); start = null; }
    }
    if (start !== null) segments.push([start, samples.length ? samples[samples.length - 1].t + STEP : sunset]);

    return {
      sunrise: sunrise, sunset: sunset, dayLen: dayLen,
      noonAlt: noonAlt, noonShadow: noonShadow,
      sunHours: sunHours, samples: samples, segments: segments,
      orientAz: orientAz
    };
  }

  function levelOf(h) { return h >= 6 ? 'full' : (h >= 2 ? 'half' : 'shade'); }

  /* ---------- 逐时日照带 ---------- */
  function renderStrip(res) {
    var strip = document.getElementById('hourStrip');
    var axis = document.getElementById('hourAxis');
    strip.innerHTML = ''; axis.innerHTML = '';

    var hStart = Math.floor(res.sunrise), hEnd = Math.ceil(res.sunset);
    var h, k, n = 0;
    for (h = hStart; h < hEnd; h += 0.5) {
      var w0 = h, w1 = h + 0.5, day = 0, sun = 0;
      for (k = 0; k < res.samples.length; k++) {
        var s = res.samples[k];
        if (s.t >= w0 && s.t < w1) { day++; if (s.sunlit) sun++; }
      }
      var cell = document.createElement('div');
      cell.className = 'cell';
      if (day === 0) cell.title = fmtTime(w0) + '–' + fmtTime(w1) + ':无太阳';
      else if (sun / day >= 0.8) { cell.classList.add('cell--sun'); cell.title = fmtTime(w0) + '–' + fmtTime(w1) + ':直射日照'; }
      else if (sun / day >= 0.2) { cell.classList.add('cell--part'); cell.title = fmtTime(w0) + '–' + fmtTime(w1) + ':部分受光'; }
      else { cell.classList.add('cell--shade'); cell.title = fmtTime(w0) + '–' + fmtTime(w1) + ':建筑遮挡'; }
      strip.appendChild(cell);
      n++;
    }
    var first = Math.ceil(hStart), ticks = [];
    for (k = 0; k <= (hEnd - hStart); k += 2) ticks.push(hStart + k);
    if (ticks[ticks.length - 1] !== hEnd) ticks.push(hEnd);
    ticks.forEach(function (t) {
      var sp = document.createElement('span');
      sp.textContent = t + '时';
      axis.appendChild(sp);
    });
    return n;
  }

  /* ---------- 剖面示意 SVG ---------- */
  function renderSection(res, P) {
    var C = {
      ground: cssVar('--page-text-muted') || '#66726E',
      build: '#9AA6A2', buildDark: '#6B7670',
      sun: cssVar('--sun-lit') || '#FCC419',
      sunStrong: cssVar('--sun-strong') || '#F08C00',
      shadow: cssVar('--shadow-fill') || 'rgba(33,40,38,0.22)',
      brand: cssVar('--page-brand-active') || '#099268',
      site: cssVar('--page-brand') || '#12B886',
      line: cssVar('--rule') || '#DBE4E1',
      text: cssVar('--page-text-secondary') || '#3B4542',
      muted: cssVar('--page-text-muted') || '#66726E',
      grass: cssVar('--page-brand-soft-strong') || '#C3FAE8'
    };
    var W = 460, Hh = 340, gy = 268, x0 = 72;
    var hasB = P.orient !== 'none';
    var Lm = hasB ? res.noonShadow : 0;
    var domainX = Math.max(Lm, P.dist, 8) * 1.18 + 2;
    var domainY = hasB ? Math.max(P.height * 1.3, res.noonAlt > 30 ? P.height : P.height * 1.3) : Math.max(res.noonAlt * 0.9, 20);
    if (hasB) domainY = Math.max(P.height * 1.5, 10);
    var s = Math.min(330 / domainX, (gy - 70) / domainY);
    var bW = 36;
    var bH = hasB ? P.height * s : 0;
    var xSite = x0 + bW + (hasB ? P.dist * s : domainX * s * 0.45);
    var shadowX = x0 + bW + Lm * s;

    var parts = [];
    parts.push('<svg viewBox="0 0 ' + W + ' ' + Hh + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="日照剖面示意图">');

    // 天空与地面
    parts.push('<rect x="30" y="30" width="' + (W - 50) + '" height="' + (gy - 30) + '" fill="' + cssVar('--page-surface') + '" rx="6"/>');
    parts.push('<line x1="30" y1="' + gy + '" x2="' + (W - 24) + '" y2="' + gy + '" stroke="' + C.ground + '" stroke-width="2"/>');
    for (var hx = 42; hx < W - 30; hx += 16) {
      parts.push('<line x1="' + hx + '" y1="' + gy + '" x2="' + (hx - 7) + '" y2="' + (gy + 8) + '" stroke="' + C.line + '" stroke-width="1"/>');
    }

    // 太阳高度角 → 剖面中的方向(示意:来自左侧天空)
    var altR = rad(res.noonAlt);
    var dirX = -Math.cos(altR), dirY = -Math.sin(altR);

    if (hasB) {
      // 阴影区
      parts.push('<rect x="' + (x0 + bW) + '" y="' + (gy - 7) + '" width="' + Math.max(Lm * s, 2) + '" height="7" fill="' + C.shadow + '"/>');
      // 建筑
      parts.push('<rect x="' + x0 + '" y="' + (gy - bH) + '" width="' + bW + '" height="' + bH + '" fill="' + C.build + '" stroke="' + C.buildDark + '" stroke-width="1"/>');
      for (var wy = gy - bH + 8; wy < gy - 8; wy += 12) {
        parts.push('<rect x="' + (x0 + 5) + '" y="' + wy + '" width="' + (bW - 10) + '" height="5" fill="#fff" opacity="0.55"/>');
      }
      parts.push('<text x="' + (x0 + bW / 2) + '" y="' + (gy - bH - 8) + '" font-size="11" fill="' + C.text + '" text-anchor="middle" font-weight="700">遮挡建筑</text>');
      parts.push('<text x="' + (x0 + bW / 2) + '" y="' + (gy - bH - 22) + '" font-size="11" fill="' + C.muted + '" text-anchor="middle">H=' + P.height + 'm</text>');

      // 正午光线:太阳 → 楼顶 → 阴影端点
      var topX = x0 + bW, topY = gy - bH;
      var sunLen = 150;
      var sunX = topX + dirX * sunLen, sunY = topY + dirY * sunLen;
      sunX = Math.max(sunX, 46);
      var k = (topY - 44) / (topY - sunY); // 保证太阳不出顶边界
      if (sunY < 44) { sunX = topX + (sunX - topX) * k; sunY = 44; }
      parts.push('<line x1="' + sunX + '" y1="' + sunY + '" x2="' + shadowX + '" y2="' + gy + '" stroke="' + C.sunStrong + '" stroke-width="1.6" stroke-dasharray="6 4"/>');
      parts.push('<circle cx="' + sunX + '" cy="' + sunY + '" r="12" fill="' + C.sun + '" stroke="' + C.sunStrong + '" stroke-width="1.5"/>');
      for (var r1 = 0; r1 < 8; r1++) {
        var aa = r1 * Math.PI / 4;
        parts.push('<line x1="' + (sunX + Math.cos(aa) * 15) + '" y1="' + (sunY + Math.sin(aa) * 15) + '" x2="' + (sunX + Math.cos(aa) * 20) + '" y2="' + (sunY + Math.sin(aa) * 20) + '" stroke="' + C.sunStrong + '" stroke-width="1.5"/>');
      }
      parts.push('<text x="' + sunX + '" y="' + (sunY - 18) + '" font-size="11" fill="' + C.sunStrong + '" text-anchor="middle" font-weight="700">正午太阳</text>');
      // 高度角标注弧
      var arcR = 56;
      parts.push('<path d="M ' + (shadowX - arcR) + ' ' + gy + ' A ' + arcR + ' ' + arcR + ' 0 0 1 ' + (shadowX - arcR * Math.cos(altR)) + ' ' + (gy - arcR * Math.sin(altR)) + '" fill="none" stroke="' + C.sunStrong + '" stroke-width="1"/>');
      parts.push('<text x="' + Math.min(shadowX - arcR - 4, W - 106) + '" y="' + (gy - 34) + '" font-size="11" fill="' + C.sunStrong + '">高度角 ' + res.noonAlt.toFixed(1) + '°</text>');
      // 阴影长度标注
      parts.push('<text x="' + ((x0 + bW + shadowX) / 2) + '" y="' + (gy - 12) + '" font-size="11" fill="' + C.muted + '" text-anchor="middle">阴影 L=' + Lm.toFixed(1) + 'm</text>');
    } else {
      // 无遮挡:太阳直射场地
      var sun2X = xSite - 120 * Math.cos(altR) * 0.8, sun2Y = gy - 120 * Math.sin(altR) * 0.8;
      sun2X = Math.max(sun2X, 52); sun2Y = Math.max(sun2Y, 46);
      parts.push('<line x1="' + sun2X + '" y1="' + sun2Y + '" x2="' + xSite + '" y2="' + gy + '" stroke="' + C.sunStrong + '" stroke-width="1.6" stroke-dasharray="6 4"/>');
      parts.push('<circle cx="' + sun2X + '" cy="' + sun2Y + '" r="12" fill="' + C.sun + '" stroke="' + C.sunStrong + '" stroke-width="1.5"/>');
      parts.push('<text x="' + sun2X + '" y="' + (sun2Y - 18) + '" font-size="11" fill="' + C.sunStrong + '" text-anchor="middle" font-weight="700">正午太阳</text>');
      parts.push('<text x="52" y="52" font-size="11" fill="' + C.text + '">四周开阔,无建筑遮挡,全天直射</text>');
    }

    // 场地(小树 + 草地)
    parts.push('<ellipse cx="' + xSite + '" cy="' + gy + '" rx="30" ry="5" fill="' + C.grass + '"/>');
    parts.push('<line x1="' + xSite + '" y1="' + gy + '" x2="' + xSite + '" y2="' + (gy - 26) + '" stroke="' + C.buildDark + '" stroke-width="2.4"/>');
    parts.push('<circle cx="' + xSite + '" cy="' + (gy - 38) + '" r="14" fill="' + C.site + '"/>');
    parts.push('<circle cx="' + (xSite - 10) + '" cy="' + (gy - 30) + '" r="9" fill="' + C.site + '" opacity="0.8"/>');
    parts.push('<circle cx="' + (xSite + 10) + '" cy="' + (gy - 30) + '" r="9" fill="' + C.site + '" opacity="0.8"/>');
    parts.push('<text x="' + xSite + '" y="' + (gy - 56) + '" font-size="11" fill="' + C.brand + '" text-anchor="middle" font-weight="700">场地</text>');

    // 距离标注
    if (hasB) {
      var dy = gy + 22;
      parts.push('<line x1="' + (x0 + bW) + '" y1="' + dy + '" x2="' + xSite + '" y2="' + dy + '" stroke="' + C.muted + '" stroke-width="1"/>');
      parts.push('<line x1="' + (x0 + bW) + '" y1="' + (dy - 4) + '" x2="' + (x0 + bW) + '" y2="' + (dy + 4) + '" stroke="' + C.muted + '" stroke-width="1"/>');
      parts.push('<line x1="' + xSite + '" y1="' + (dy - 4) + '" x2="' + xSite + '" y2="' + (dy + 4) + '" stroke="' + C.muted + '" stroke-width="1"/>');
      parts.push('<text x="' + ((x0 + bW + xSite) / 2) + '" y="' + (dy + 16) + '" font-size="11" fill="' + C.muted + '" text-anchor="middle">场地与建筑距离 D=' + P.dist + 'm</text>');
      // 朝向标注
      parts.push('<text x="' + (W - 40) + '" y="52" font-size="11" fill="' + C.muted + '" text-anchor="end">剖切方向:场地 → 朝' + P.orient + '(建筑一侧)</text>');
    } else {
      parts.push('<text x="' + (W - 40) + '" y="52" font-size="11" fill="' + C.muted + '" text-anchor="end">剖面示意(任意方向)</text>');
    }
    parts.push('</svg>');
    document.getElementById('figSection').innerHTML = parts.join('');
  }

  /* ---------- 方位平面示意 SVG ---------- */
  function renderPlan(res, P) {
    var C = {
      brand: cssVar('--page-brand') || '#12B886',
      brandSoft: cssVar('--page-brand-soft-strong') || '#C3FAE8',
      brandText: cssVar('--page-brand-text') || '#087F5B',
      sun: cssVar('--sun-lit') || '#FCC419',
      sunStrong: cssVar('--sun-strong') || '#F08C00',
      track: cssVar('--chart-series-2') || '#228BE6',
      line: cssVar('--rule') || '#DBE4E1',
      text: cssVar('--page-text-secondary') || '#3B4542',
      muted: cssVar('--page-text-muted') || '#66726E'
    };
    var W = 400, Hh = 340, cx = 200, cy = 176, R = 118;
    function pt(az, r) {
      var a = rad(az - 90);
      return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
    }
    var parts = [];
    parts.push('<svg viewBox="0 0 ' + W + ' ' + Hh + '" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="方位与太阳轨迹平面示意图">');
    parts.push('<rect x="10" y="14" width="' + (W - 20) + '" height="' + (Hh - 24) + '" fill="' + cssVar('--page-surface') + '" rx="6"/>');

    // 罗盘
    parts.push('<circle cx="' + cx + '" cy="' + cy + '" r="' + R + '" fill="#fff" stroke="' + C.line + '" stroke-width="1.2"/>');
    parts.push('<circle cx="' + cx + '" cy="' + cy + '" r="' + R * 0.55 + '" fill="none" stroke="' + C.line + '" stroke-width="0.8" stroke-dasharray="3 4"/>');
    var dirs = [['北', 0], ['东', 90], ['南', 180], ['西', 270]];
    dirs.forEach(function (d) {
      var p = pt(d[1], R + 14);
      parts.push('<text x="' + p[0] + '" y="' + (p[1] + 4) + '" font-size="12" fill="' + C.text + '" text-anchor="middle" font-weight="700">' + d[0] + '</text>');
      var p2 = pt(d[1], R - 6), p3 = pt(d[1] + 180, R - 6);
      parts.push('<line x1="' + p2[0] + '" y1="' + p2[1] + '" x2="' + p3[0] + '" y2="' + p3[1] + '" stroke="' + C.line + '" stroke-width="0.8"/>');
    });

    // 遮挡建筑扇区
    if (res.orientAz !== null) {
      var a1 = res.orientAz - HALF_ANGLE, a2 = res.orientAz + HALF_ANGLE;
      var w1 = pt(a1, R), w2 = pt(a2, R);
      parts.push('<path d="M ' + cx + ' ' + cy + ' L ' + w1[0] + ' ' + w1[1] + ' A ' + R + ' ' + R + ' 0 0 1 ' + w2[0] + ' ' + w2[1] + ' Z" fill="' + C.brandSoft + '" stroke="' + C.brand + '" stroke-width="1"/>');
      var lb = pt(res.orientAz, R * 0.72);
      parts.push('<text x="' + lb[0] + '" y="' + (lb[1] + 3) + '" font-size="10.5" fill="' + C.brandText + '" text-anchor="middle" font-weight="700">遮挡</text>');
      parts.push('<text x="' + lb[0] + '" y="' + (lb[1] + 15) + '" font-size="10.5" fill="' + C.brandText + '" text-anchor="middle">建筑</text>');
    }

    // 太阳轨迹(按高度角映射半径:越高越近圆心)
    var trackPts = [];
    for (var i = 0; i < res.samples.length; i++) {
      var sm = res.samples[i];
      var rr = R * 0.92 * (1 - sm.alt / 97);
      trackPts.push(pt(sm.az, Math.max(rr, 10)).join(','));
    }
    if (trackPts.length) {
      parts.push('<polyline points="' + trackPts.join(' ') + '" fill="none" stroke="' + C.track + '" stroke-width="1.8"/>');
    }
    // 日出 / 正午 / 日落标注
    function dot(az, alt, color, r) {
      var rr = R * 0.92 * (1 - alt / 97);
      var p = pt(az, Math.max(rr, 10));
      return '<circle cx="' + p[0] + '" cy="' + p[1] + '" r="' + r + '" fill="' + color + '" stroke="#fff" stroke-width="1"/>' +
             '<text x="' + p[0] + '" y="' + (p[1] - 8) + '" font-size="10" fill="' + C.muted + '" text-anchor="middle">';
    }
    var sr = res.samples[0], ss = res.samples[res.samples.length - 1];
    var noonP = solarPos(P.lat, P.decl, 0);
    var dn = pt(noonP.az, Math.max(R * 0.92 * (1 - noonP.alt / 97), 10));
    parts.push(dot(sr.az, sr.alt, '#fff', 4.5) + '日出 ' + fmtTime(res.sunrise) + '</text>');
    parts.push('<circle cx="' + dn[0] + '" cy="' + dn[1] + '" r="8" fill="' + C.sun + '" stroke="' + C.sunStrong + '" stroke-width="1.5"/>');
    parts.push('<text x="' + dn[0] + '" y="' + (dn[1] - 12) + '" font-size="10" fill="' + C.sunStrong + '" text-anchor="middle" font-weight="700">正午 ' + fmtTime(12) + '</text>');
    parts.push(dot(ss.az, ss.alt, '#fff', 4.5) + '日落 ' + fmtTime(res.sunset) + '</text>');

    // 场地(中心)
    parts.push('<circle cx="' + cx + '" cy="' + cy + '" r="7" fill="' + C.brand + '"/>');
    parts.push('<text x="' + cx + '" y="' + (cy + 22) + '" font-size="11" fill="' + C.brandText + '" text-anchor="middle" font-weight="700">场地</text>');
    parts.push('</svg>');
    document.getElementById('figPlan').innerHTML = parts.join('');
  }

  /* ---------- 渲染结果 ---------- */
  function render(P, res) {
    var lv = levelOf(res.sunHours);
    var info = PLANTS[lv];
    var hoursStr = res.sunHours.toFixed(1);
    var seasonCN = P.season === 'winter' ? '冬至' : '夏至';

    document.getElementById('resultSub').textContent =
      P.city + '(北纬 ' + P.lat.toFixed(1) + '°)· ' + seasonCN + '日 · ' +
      (P.orient === 'none' ? '四周开阔' : '朝' + P.orient + ' · 建筑 ' + P.height + 'm · 距离 ' + P.dist + 'm');

    // 判定文字
    document.getElementById('verdictLead').innerHTML =
      '<strong>' + P.city + ' · ' + seasonCN + '日</strong>:场地有效直射日照约 ' +
      '<mark class="key">' + hoursStr + ' 小时</mark>(昼长 ' + res.dayLen.toFixed(1) + ' 小时),光照等级判定为 ' +
      '<span class="level-tag ' + info.cls + '">' + info.name + '</span> 场地。';
    var segText = res.segments.length
      ? res.segments.map(function (sg) { return fmtTime(sg[0]) + '–' + fmtTime(sg[1]); }).join('、')
      : '全天基本无直射光';
    var noonHit = res.orientAz === null ? false :
      angDiff(180, res.orientAz) <= HALF_ANGLE && res.noonShadow >= P.dist;
    document.getElementById('verdictSub').textContent =
      '日出 ' + fmtTime(res.sunrise) + ' · 日落 ' + fmtTime(res.sunset) + ';正午太阳高度角 ' + res.noonAlt.toFixed(1) + '°,建筑正午阴影约 ' +
      res.noonShadow.toFixed(1) + ' m(场地距建筑 ' + P.dist + ' m,正午时刻' + (noonHit ? '处于阴影范围内' : '不受阴影覆盖') + ')。有效日照时段:约 ' + segText + '。';
    document.getElementById('verdictAdvice').textContent = '应用建议:' + info.advice;

    // 指标卡
    document.getElementById('mHours').textContent = hoursStr;
    document.getElementById('mHoursCtx').textContent = '日出 ' + fmtTime(res.sunrise) + ' · 日落 ' + fmtTime(res.sunset);
    document.getElementById('mLevel').innerHTML = '<span class="level-tag ' + info.cls + '">' + info.name + '</span>';
    document.getElementById('mNoonAlt').textContent = res.noonAlt.toFixed(1);
    document.getElementById('mNoonCtx').textContent = '当地纬度 ' + P.lat.toFixed(1) + '°N';
    document.getElementById('mShadow').textContent = res.orientAz === null ? '—' : res.noonShadow.toFixed(1);
    document.getElementById('mShadowCtx').textContent = res.orientAz === null
      ? '无遮挡建筑'
      : '楼高 ' + P.height + 'm ÷ tan ' + res.noonAlt.toFixed(1) + '°';

    // 逐时带
    document.getElementById('stripCaption').textContent =
      '日出 ' + fmtTime(res.sunrise) + ' · 日落 ' + fmtTime(res.sunset) + ' · 昼长 ' + res.dayLen.toFixed(1) + 'h';
    renderStrip(res);
    document.getElementById('stripTakeaway').textContent = res.segments.length
      ? '可见该场地当天直射光集中在 ' + segText + ' 时段,' + (res.sunHours >= res.dayLen * 0.8 ? '全天绝大部分时间受光良好。' : '其余白天时段受建筑遮挡或处于晨昏低角度过渡期。')
      : '可见该场地当天基本处于建筑阴影与漫射光环境中,仅有天空散射光。';

    // 示意图
    renderSection(res, P);
    renderPlan(res, P);
    document.getElementById('figSectionNote').textContent = res.orientAz === null
      ? '场地无近旁遮挡,正午太阳高度角 ' + res.noonAlt.toFixed(1) + '°,全天直射。'
      : '正午太阳沿橙色虚线入射,建筑在地面投下约 ' + res.noonShadow.toFixed(1) + ' m 阴影;场地标记处' + (noonHit ? '位于阴影范围内(正午被遮挡)' : '位于阴影范围外(正午可受光)') + '。';

    // 植物表
    document.getElementById('plantCaption').textContent = '适配植物清单 — ' + info.name + '(' + hoursStr + 'h 直射光)';
    var tb = document.getElementById('plantTbody');
    tb.innerHTML = info.rows.map(function (r) {
      return '<tr><th scope="row">' + r[0] + '</th><td>' + r[1] + '</td><td>' + r[2] + '</td></tr>';
    }).join('');
    document.getElementById('plantExtra').textContent = info.extra +
      ' 提示:清单为华东及相似气候区常用种类,实际项目请结合当地市树市花、苗木行情与《城市绿地设计规范》复核选型。';

    document.getElementById('resultEmpty').hidden = true;
    document.getElementById('resultBody').hidden = false;
  }

  /* ---------- 表单交互 ---------- */
  function init() {
    var citySel = document.getElementById('city');
    CITIES.forEach(function (c, i) {
      var op = document.createElement('option');
      op.value = c[1]; op.textContent = c[0] + '(' + c[1].toFixed(1) + '°N)';
      if (c[0] === '上海') op.selected = true;
      citySel.appendChild(op);
    });

    var orientSel = document.getElementById('orient');
    var hInput = document.getElementById('height');
    var dInput = document.getElementById('dist');
    orientSel.addEventListener('change', function () {
      var none = orientSel.value === 'none';
      hInput.disabled = none; dInput.disabled = none;
    });

    var form = document.getElementById('sunForm');
    var btn = document.getElementById('calcBtn');
    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var cityTxt = citySel.options[citySel.selectedIndex].textContent;
      var P = {
        lat: parseFloat(citySel.value),
        city: cityTxt.replace(/\(.*\)/, ''),
        orient: orientSel.value,
        height: Math.min(60, Math.max(2, parseFloat(hInput.value) || 18)),
        dist: Math.min(120, Math.max(1, parseFloat(dInput.value) || 15)),
        season: form.querySelector('input[name="season"]:checked').value,
        decl: 0
      };
      P.decl = P.season === 'winter' ? -23.44 : 23.44;
      hInput.value = P.height; dInput.value = P.dist;

      btn.disabled = true;
      var oldHtml = btn.innerHTML;
      btn.innerHTML = '正在模拟太阳轨迹…';
      setTimeout(function () {
        var res = compute(P.lat, P.decl, P.orient, P.height, P.dist);
        render(P, res);
        btn.disabled = false;
        btn.innerHTML = oldHtml;
        document.getElementById('result').scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 550);
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
