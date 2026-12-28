const checked = enabled => enabled ? 'checked' : '';

function newGroups(input) {
  const result = unique(input.value.split(/[,，\n]/).map(clean).filter(Boolean));
  if (result.some(name => reservedNames.includes(name))) throw Error('all 和 ungrouped 是筛选保留字，请换个名称');
  return result;
}

function downloadBackup(value) {
  const json = JSON.stringify(value, null, 2);
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'bilibili-office-reader-' + new Date().toISOString().slice(0, 10) + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function createDialogs({ root, settings, changed, toast }) {
  const app = root.querySelector('#app');
  const layer = root.querySelector('#modal');
  const find = selector => layer.querySelector(selector);
  let previous;

  function close() {
    if (layer.hidden) return;
    layer.hidden = true;
    layer.replaceChildren();
    app.inert = false;
    previous?.focus({ preventScroll: true });
    previous = null;
  }

  function showError(reason) {
    const error = find('[role="alert"]');
    if (error) {
      setText(error, reason.message || '未能保存，请重试');
      error.focus({ preventScroll: true });
    }
  }

  function finish(message) {
    close();
    changed();
    toast(message);
  }

  function open(title, body, save) {
    if (layer.hidden) previous = root.activeElement;
    layer.innerHTML = `<section class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
      <header class="panel-title"><h2 id="dialog-title">${esc(title)}</h2>
        <button class="icon" aria-label="关闭" data-close>${icon('close')}</button></header>
      <form autocomplete="off">
        <div class="fields">${body}</div>
        <div role="alert" tabindex="-1"></div>
        <footer><button type="button" data-close class="secondary">取消</button><button type="submit" class="primary">保存</button></footer>
      </form></section>`;
    layer.hidden = false;
    app.inert = true;
    for (const control of layer.querySelectorAll('input, select')) {
      control.name = control.id || (control.type === 'checkbox' ? 'group' : 'group-name');
    }
    find('form').onsubmit = event => {
      event.preventDefault();
      try {
        save();
        finish('已保存');
      } catch (error) { showError(error); }
    };
    find('[data-focus], input:not([type="file"]), select')?.focus();
  }

  layer.onclick = event => {
    if (event.target === layer || event.target.closest('[data-close]')) close();
  };
  layer.onkeydown = event => trapTab(event, layer);

  function assign(item) {
    const value = settings.value;
    const selected = groupsFor(value, item);
    const choices = value.groups.map(name =>
      `<label class="choice"><input type="checkbox" value="${esc(name)}" ${checked(selected.includes(name))}>${esc(name)}</label>`
    ).join('');
    open('设置分组 · ' + item.author, `
      ${choices ? `<div class="choices">${choices}</div>` : '<p>新建一个分组，就能单独看这位 UP 主的动态。</p>'}
      <label class="field">新建并加入<input id="new-groups" type="text" placeholder="多个名称用逗号分隔"></label>`, () => {
      const names = [...layer.querySelectorAll(':checked')].map(input => input.value);
      settings.save(assignGroups(value, item, names, newGroups(find('#new-groups'))));
    });
  }

  function manage() {
    const value = settings.value;
    const rows = value.groups.map(name => `<div class="group-row" data-group="${esc(name)}">
        <input type="text" aria-label="分组名称" value="${esc(name)}">
        <label class="choice"><input type="checkbox" ${checked(value.alertGroups.includes(name))}>提醒</label>
        <button type="button" class="link" data-remove>删除</button></div>`).join('');
    open('管理分组', `<p>选中「提醒」后，这个分组有新动态时会在页内提示。</p>
      ${rows ? `<div class="rows">${rows}</div>` : ''}
      <label class="field">新建分组<input type="text" id="new-groups" placeholder="例如 财经，游戏"></label>`, () => {
      const map = new Map(), alerts = [];
      for (const row of layer.querySelectorAll('.group-row:not(.removed)')) {
        const old = row.dataset.group;
        const name = clean(row.querySelector('input').value);
        if (!name) throw Error('分组名不能为空，不需要的分组可点击删除');
        if (name !== old && reservedNames.includes(name)) throw Error('请换一个分组名');
        map.set(old, name);
        if (row.querySelector('input:checked')) alerts.push(name);
      }
      settings.save(renameGroups(value, map, newGroups(find('#new-groups')), alerts));
    });
    for (const button of layer.querySelectorAll('[data-remove]')) {
      button.onclick = () => {
        const row = button.closest('.group-row');
        const removing = row.classList.toggle('removed');
        for (const field of row.querySelectorAll('input')) field.disabled = removing;
        setText(button, removing ? '撤销' : '删除');
      };
    }
  }

  function preferences() {
    const value = settings.value, p = value.preferences;
    const options = (values, current, suffix) => values.map(n =>
      `<option value="${n}" ${n === current ? 'selected' : ''}>${n}${suffix}</option>`).join('');
    open('阅读设置', `<div class="field-pair">
      <label class="field">正文字号<select id="font">${options(fontSizes, p.fontSize, ' px')}</select></label>
      <label class="field">行距<select id="height">${options(lineHeights, p.lineHeight, ' 倍')}</select></label></div>
      <div class="sample">把今天想看的动态，留在手边。<br>文字读着舒服就好。</div>
      <section><div class="between">
          <label class="choice"><input id="auto" type="checkbox" ${checked(value.autoRefresh)}>空闲时自动检查</label>
          <select id="minutes" aria-label="检查间隔">${options(intervals, value.refreshMinutes, ' 分钟')}</select>
        </div><p>离开页面时暂停，切回来时检查是否已到时间。</p></section>
      <section>
        <label class="choice"><input id="notifications" type="checkbox" ${checked(p.notifications)}>接收分组系统通知</label>
        <label class="choice"><input id="preview" type="checkbox" ${checked(p.preview)}>在通知中显示作者和正文摘要</label>
        <p>提醒分组可在「管理分组」中选择。</p>
      </section>
      <section><div class="backup"><strong>配置备份</strong>
        <button class="link" type="button" id="export">导出</button><button class="link" type="button" id="import">导入</button>
        <input type="file" hidden id="file" accept=".json,application/json">
        ${GM_getValue(storageKey('before-import'), '') ? '<button type="button" class="link" id="undo">撤销导入</button>' : ''}
      </div><p>包含分组、作者归属和已保存的偏好。</p><div id="import-choice" hidden></div></section>`, () => {
      settings.save({
        autoRefresh: find('#auto').checked, refreshMinutes: Number(find('#minutes').value),
        preferences: {
          fontSize: Number(find('#font').value), lineHeight: Number(find('#height').value),
          notifications: find('#notifications').checked, preview: find('#preview').checked
        }
      });
    });
    const preview = () => {
      find('.sample').style.fontSize = find('#font').value + 'px';
      find('.sample').style.lineHeight = find('#height').value;
      find('#minutes').disabled = !find('#auto').checked;
      find('#preview').disabled = !find('#notifications').checked;
    };
    find('form').onchange = preview;
    preview();
    find('#export').onclick = () => downloadBackup(value);
    find('#import').onclick = () => find('#file').click();
    find('#undo')?.addEventListener('click', () => {
      try { settings.undo(); finish('已恢复到上一次导入前'); } catch (error) { showError(error); }
    });
    const file = find('#file'), choice = find('#import-choice');
    file.onchange = async () => {
      const selected = file.files[0];
      if (!selected) return;
      file.value = '';
      choice.hidden = true;
      try {
        const input = validateBackup(JSON.parse(await selected.text()));
        if (!choice.isConnected) return;
        setText(find('[role="alert"]'), '');
        choice.innerHTML = `<p>读到 ${input.groups.length} 个分组、${Object.keys(input.authorGroups).length} 位作者。替换会覆盖现有分组和设置。</p>
          <button class="secondary" type="button" data-merge>合并分组</button>
          <button class="secondary" type="button" data-replace>全部替换</button>`;
        choice.hidden = false;
        choice.onclick = event => {
          const button = event.target.closest('button');
          if (!button) return;
          try { settings.restore(input, button.hasAttribute('data-merge')); finish('导入成功，可在阅读设置里撤销'); }
          catch (error) { showError(error); }
        };
        choice.querySelector('button').focus();
      } catch (error) {
        if (choice.isConnected) showError(error instanceof SyntaxError ? Error('无法解析文件，请选择 JSON 备份') : error);
      }
    };
  }

  return { assign, manage, preferences, close, get opened() { return !layer.hidden; } };
}
