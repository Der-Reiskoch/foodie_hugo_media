// Client of the local image picker. The selection is mirrored to #js-image-picker[data-selection]
// and window.imagePickerSelection as [{group, path, alt, markdown}] so an agent can read it via
// `cmux browser eval`.
(function () {
    var root = document.getElementById('js-image-picker');
    var results = document.getElementById('js-image-picker-results');
    var groupsInput = document.getElementById('js-image-picker-groups');
    var allOut = document.getElementById('js-image-picker-all');
    var stats = document.getElementById('js-image-picker-stats');
    var params = new URLSearchParams(window.location.search);
    var max = parseInt(params.get('max'), 10) || 120;

    var all = [];
    var byPath = {};
    var selected = {};

    var norm = function (s) {
        return (s || '')
            .toLowerCase()
            .replace(/[_\-\s]+/g, ' ')
            .trim();
    };

    // Alt text from the filename: drop extension, date and step prefixes, underscores become spaces.
    var altFromPath = function (p) {
        var name = p
            .split('/')
            .pop()
            .replace(/\.[a-z]+$/i, '')
            .replace(/^\d{8}_/, '')
            .replace(/^\d{1,2}_/, '')
            .replace(/[_-]+/g, ' ')
            .trim();
        return name.charAt(0).toUpperCase() + name.slice(1);
    };

    var parseGroups = function (lines) {
        return lines
            .map(function (line) {
                var i = line.indexOf(':');
                if (i < 0) return null;
                var label = line.slice(0, i).trim();
                var terms = line
                    .slice(i + 1)
                    .split(',')
                    .map(norm)
                    .filter(Boolean);
                return label && terms.length ? { label: label, terms: terms } : null;
            })
            .filter(Boolean);
    };

    var markdown = function (e) {
        var alt = e.alt.replace(/"/g, "'");
        return '![' + alt + '](' + e.p + ' "' + alt + '")';
    };

    var update = function () {
        var sel = [];
        document.querySelectorAll('.image-picker__group').forEach(function (g) {
            var label = g.getAttribute('data-label');
            var lines = [];
            g.querySelectorAll('.image-picker__card.is-selected').forEach(function (c) {
                var e = byPath[c.getAttribute('data-path')];
                var md = markdown(e);
                lines.push(md);
                sel.push({ group: label, path: e.p, alt: e.alt, markdown: md });
            });
            g.querySelector('textarea').value = lines.join('\n\n');
        });
        allOut.value = sel
            .map(function (s) {
                return s.markdown;
            })
            .join('\n\n');
        root.setAttribute('data-selection', JSON.stringify(sel));
        window.imagePickerSelection = sel;
    };

    var copyButton = function (targetId) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'image-picker__button is-secondary';
        b.setAttribute('data-copy', targetId);
        b.textContent = 'Kopieren';
        return b;
    };

    var card = function (e, group) {
        var el = document.createElement('div');
        el.className = 'image-picker__card';
        el.setAttribute('data-path', e.p);
        if (selected[group.label + '|' + e.p]) el.classList.add('is-selected');

        var img = document.createElement('img');
        img.loading = 'lazy';
        img.alt = e.alt;
        img.src = e.w ? e.p.replace(/\.(jpe?g|png)$/i, '.webp') : e.p;
        el.appendChild(img);

        // Orange square: ahaan-thai images (_thaiindex), green square: everything else (der-reiskoch).
        var thai = e.p.indexOf('/media/_thaiindex/') === 0;
        var alt = document.createElement('div');
        alt.className = 'image-picker__alt';
        var mark = document.createElement('span');
        mark.className = 'image-picker__mark ' + (thai ? 'is-ahaan-thai' : 'is-reiskoch');
        mark.title = thai ? 'ahaan-thai' : 'der-reiskoch';
        alt.appendChild(mark);
        alt.appendChild(document.createTextNode(e.alt));
        el.appendChild(alt);

        var meta = document.createElement('div');
        meta.className = 'image-picker__meta';
        meta.textContent = e.p.replace(/^\/media\//, '') + (e.d ? ' · ' + e.d : '');
        el.appendChild(meta);

        el.addEventListener('click', function () {
            el.classList.toggle('is-selected');
            var key = group.label + '|' + e.p;
            if (el.classList.contains('is-selected')) selected[key] = true;
            else delete selected[key];
            update();
        });
        return el;
    };

    var render = function (groups) {
        results.innerHTML = '';
        groups.forEach(function (group, gi) {
            var matches = all
                .filter(function (e) {
                    return group.terms.some(function (t) {
                        return e.hay.indexOf(t) >= 0;
                    });
                })
                .sort(function (a, b) {
                    return b.d.localeCompare(a.d) || a.p.localeCompare(b.p);
                });

            var section = document.createElement('section');
            section.className = 'image-picker__group';
            section.setAttribute('data-label', group.label);
            var h = document.createElement('h2');
            h.textContent =
                group.label + ' (' + matches.length + (matches.length > max ? ', zeige ' + max : '') + ')';
            section.appendChild(h);

            var grid = document.createElement('div');
            grid.className = 'image-picker__grid';
            matches.slice(0, max).forEach(function (e) {
                grid.appendChild(card(e, group));
            });
            section.appendChild(grid);

            var out = document.createElement('div');
            out.className = 'image-picker__output';
            var ta = document.createElement('textarea');
            ta.id = 'js-image-picker-out-' + gi;
            ta.readOnly = true;
            out.appendChild(ta);
            out.appendChild(copyButton(ta.id));
            section.appendChild(out);

            results.appendChild(section);
        });
        update();
    };

    var currentLines = function () {
        return groupsInput.value
            .split('\n')
            .map(function (l) {
                return l.trim();
            })
            .filter(Boolean);
    };

    document.getElementById('js-image-picker-form').addEventListener('submit', function (ev) {
        ev.preventDefault();
        var lines = currentLines();
        var next = new URLSearchParams();
        lines.forEach(function (l) {
            next.append('g', l);
        });
        if (params.get('max')) next.set('max', params.get('max'));
        history.replaceState(null, '', '?' + next.toString());
        render(parseGroups(lines));
    });

    document.addEventListener('click', function (ev) {
        var b = ev.target.closest('[data-copy]');
        if (!b) return;
        var text = document.getElementById(b.getAttribute('data-copy')).value;
        navigator.clipboard.writeText(text).then(function () {
            b.textContent = 'Kopiert';
            setTimeout(function () {
                b.textContent = 'Kopieren';
            }, 1500);
        });
    });

    groupsInput.value = params.getAll('g').join('\n');

    fetch('/api/index')
        .then(function (r) {
            return r.json();
        })
        .then(function (data) {
            all = data.imgs.map(function (e) {
                e.alt = altFromPath(e.p);
                e.hay = norm(e.p);
                byPath[e.p] = e;
                return e;
            });
            stats.textContent = all.length + ' Bilder im Index (' + data.ms + ' ms)';
            render(parseGroups(currentLines()));
        })
        .catch(function (err) {
            stats.textContent = 'Index konnte nicht geladen werden: ' + err;
        });
})();
