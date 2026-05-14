// Wrapper para convertir iconos Lucide en componentes React.
// Lucide global expone: lucide.icons.[nombreKebab] = [tag, attrs, children]
// donde children es un array de [tag, attrs] pairs.

function kebabize(name) {
  return name.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase();
}

function makeIcon(name) {
  const kebab = kebabize(name);
  return function LucideIcon({ size = 24, color = 'currentColor', strokeWidth = 2, style = {}, ...rest }) {
    const iconData = lucide.icons[kebab] || lucide.icons[name.toLowerCase()];
    if (!iconData) {
      console.warn('Icono Lucide no encontrado:', name, kebab);
      return null;
    }
    // iconData puede ser un array [tag, attrs, children] o un objeto IconNode
    let attrs, children;
    if (Array.isArray(iconData)) {
      attrs = iconData[1];
      children = iconData[2] || [];
    } else if (iconData.toSvg) {
      // Versión nueva: tiene toSvg
      const svgStr = iconData.toSvg({ width: size, height: size, stroke: color, 'stroke-width': strokeWidth });
      return React.createElement('span', {
        style: { display: 'inline-flex', alignItems: 'center', ...style },
        dangerouslySetInnerHTML: { __html: svgStr },
        ...rest,
      });
    } else if (iconData.iconNode) {
      children = iconData.iconNode;
      attrs = iconData.attrs || {};
    } else {
      console.warn('Formato de icono desconocido para', name);
      return null;
    }

    return React.createElement('svg', {
      xmlns: 'http://www.w3.org/2000/svg',
      width: size,
      height: size,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: color,
      strokeWidth: strokeWidth,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      style: { display: 'inline-block', verticalAlign: 'middle', ...style },
      ...rest,
    }, children.map(([tag, attrs], i) => React.createElement(tag, { key: i, ...attrs })));
  };
}

// Generar todos los iconos que la app usa
const lucideReact = {};
[
  'Camera', 'Plus', 'Search', 'Package', 'FlaskConical', 'TestTubes', 'Wrench', 'Boxes',
  'AlertTriangle', 'Calendar', 'TrendingDown', 'TrendingUp', 'Edit3', 'Trash2', 'X',
  'ChevronRight', 'Home', 'BarChart3', 'Download', 'ArrowDown', 'ArrowUp', 'Clock',
  'ScanLine', 'ImageIcon', 'Check', 'Loader2'
].forEach(name => {
  lucideReact[name] = makeIcon(name);
});

window.lucideReact = lucideReact;
