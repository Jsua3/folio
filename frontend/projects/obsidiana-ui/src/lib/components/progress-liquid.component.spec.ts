import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ProgressLiquidComponent } from './progress-liquid.component';

/**
 * og-progress-liquid es el momento firma de Cauce: el numero central debe
 * leerse igual de bien sobre el vaso vacio que sobre el agua champagne, en
 * los dos temas. El viejo mecanismo (mix-blend-mode: difference) asumia un
 * sustrato oscuro; en tema claro invierte el color del numero segun cuanta
 * agua haya. La solucion es de mecanismo, no de color: dos capas de texto
 * identicas recortadas al mismo nivel del agua, cada una con su tinta
 * explicita y predecible.
 */
describe('ProgressLiquidComponent — centro sin mix-blend-mode', () => {
  function montar(value: number, label = 'Progreso') {
    const fixture = TestBed.createComponent(ProgressLiquidComponent);
    fixture.componentRef.setInput('value', value);
    fixture.componentRef.setInput('label', label);
    fixture.detectChanges();
    return fixture;
  }

  it('duplica el numero en dos capas ocultas al lector sin duplicar la lectura accesible', () => {
    const fixture = montar(0.42);
    const raiz: HTMLElement = fixture.nativeElement;

    const fuera = raiz.querySelector('.og-liquid__center--fuera');
    const dentro = raiz.querySelector('.og-liquid__center--dentro');
    expect(fuera, 'falta la capa de fuera').not.toBeNull();
    expect(dentro, 'falta la capa de dentro').not.toBeNull();
    expect(fuera!.getAttribute('aria-hidden'), 'la capa de fuera debe ser aria-hidden').toBe('true');
    expect(dentro!.getAttribute('aria-hidden'), 'la capa de dentro debe ser aria-hidden').toBe('true');

    // El contenedor sigue siendo la unica superficie accesible: un solo
    // role="img" en todo el componente, con el porcentaje en su aria-label.
    const conRolImagen = raiz.querySelectorAll('[role="img"]');
    expect(conRolImagen.length, 'debe existir un unico role="img"').toBe(1);
    expect(conRolImagen[0].getAttribute('aria-label')).toContain('42%');

    // El numero vive dos veces en el DOM (una por capa) pero ninguna copia
    // agrega su propio role o aria-label: duplicar el texto no duplica su
    // lectura por lector de pantalla.
    expect(raiz.querySelectorAll('.og-liquid__pct').length, 'debe haber dos copias del numero').toBe(2);
    expect(fuera!.getAttribute('role')).toBeNull();
    expect(dentro!.getAttribute('role')).toBeNull();
  });

  it('el recorte de la capa de dentro sigue el nivel del agua', () => {
    // waterY = 100 - min(1, max(0, value)) * 96 — calculado a mano contra la
    // formula del componente, no reescrito aqui, para no probar la propia
    // expresion que se esta verificando.
    const casos: Array<[number, string]> = [
      [0, 'inset(100% 0 0 0)'],
      [1, 'inset(4% 0 0 0)'],
      [0.5, 'inset(52% 0 0 0)'],
    ];

    for (const [value, esperado] of casos) {
      const fixture = montar(value);
      const dentro = fixture.nativeElement.querySelector('.og-liquid__center--dentro') as HTMLElement;
      expect(getComputedStyle(dentro).clipPath, `value=${value}`).toBe(esperado);
    }
  });

  it('el porcentaje ya no usa mix-blend-mode: difference', () => {
    // Este assert lee el estilo COMPUTADO por Angular+jsdom (la hoja de
    // estilos real del componente), no la cadena fuente. jsdom no rellena el
    // valor inicial del spec CSS ("normal") para una propiedad que ninguna
    // regla fija: cuando nada la establece, getComputedStyle().mixBlendMode
    // da '' — se verificó aparte que ANTES de este fix (con la regla vieja
    // todavia en el componente) esta misma consulta devolvia 'difference' a
    // secas, lo que confirma que sí se está inspeccionando la hoja real.
    // El invariante que se puede probar honestamente aquí es "ya no es
    // difference", no "es normal".
    const fixture = montar(0.6);
    const capas = fixture.nativeElement.querySelectorAll('.og-liquid__pct');
    expect(capas.length).toBeGreaterThan(0);
    for (const capa of Array.from(capas)) {
      expect(getComputedStyle(capa as Element).mixBlendMode).not.toBe('difference');
    }
  });
});
