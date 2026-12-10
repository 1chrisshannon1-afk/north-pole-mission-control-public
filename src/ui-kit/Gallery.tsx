import type { ReactNode } from 'react';
import { Badge } from './Badge';
import { BUTTON_SIZES, BUTTON_VARIANTS, Button } from './Button';
import { Card } from './Card';
import { Mascot } from './Mascot';
import { Gauge } from './Gauge';
import { KitTheme } from './KitTheme';
import { Meter } from './Meter';
import { Panel } from './Panel';
import { Ticker } from './Ticker';
import { Toast, ToastRegion } from './Toast';
import { TONES } from './tokens';

export interface GalleryEntry {
  component: string;
  state: string;
  node: ReactNode;
  wide?: boolean;
}

const noop = () => undefined;

const readings = [
  { state: 'empty', value: 0 },
  { state: 'half', value: 50 },
  { state: 'full', value: 100 },
  { state: 'no reading', value: null },
] as const;

/** Every component in every state it has. `/kit` renders this list and nothing else. */
export function galleryEntries(): GalleryEntry[] {
  return [
    ...TONES.map((tone) => ({
      component: 'Panel',
      state: tone,
      node: (
        <Panel title="Panel title" tone={tone}>
          Panel content
        </Panel>
      ),
    })),
    {
      component: 'Panel',
      state: 'untitled',
      node: <Panel>Panel content with no title</Panel>,
    },
    {
      component: 'Panel',
      state: 'with aside',
      node: (
        <Panel title="Panel title" aside={<Badge tone="good">Live</Badge>}>
          Panel content
        </Panel>
      ),
    },
    ...TONES.map((tone) => ({
      component: 'Card',
      state: tone,
      node: (
        <Card
          title="Card title"
          tone={tone}
          badge={<Badge tone={tone}>Status</Badge>}
          footer="Footer line"
        >
          Card body
        </Card>
      ),
    })),
    {
      component: 'Card',
      state: 'selected',
      node: (
        <Card title="Card title" selected footer="Footer line">
          Card body
        </Card>
      ),
    },
    { component: 'Card', state: 'untitled', node: <Card>Card body with no title</Card> },
    ...TONES.flatMap((tone) => [
      { component: 'Badge', state: `${tone} outline`, node: <Badge tone={tone}>{tone}</Badge> },
      {
        component: 'Badge',
        state: `${tone} solid`,
        node: (
          <Badge tone={tone} solid>
            {tone}
          </Badge>
        ),
      },
    ]),
    ...BUTTON_VARIANTS.flatMap((variant) =>
      BUTTON_SIZES.flatMap((size) => [
        {
          component: 'Button',
          state: `${variant} ${size} default`,
          node: (
            <Button variant={variant} size={size}>
              Button
            </Button>
          ),
        },
        {
          component: 'Button',
          state: `${variant} ${size} disabled`,
          node: (
            <Button variant={variant} size={size} disabled>
              Button
            </Button>
          ),
        },
        {
          component: 'Button',
          state: `${variant} ${size} busy`,
          node: (
            <Button variant={variant} size={size} busy>
              Working
            </Button>
          ),
        },
      ]),
    ),
    ...TONES.flatMap((tone) =>
      readings.map(({ state, value }) => ({
        component: 'Meter',
        state: `${tone} ${state}`,
        node: (
          <Meter label="Meter label" value={value} tone={tone} format={(n) => `${String(n)}%`} />
        ),
      })),
    ),
    ...TONES.flatMap((tone) =>
      readings.map(({ state, value }) => ({
        component: 'Gauge',
        state: `${tone} ${state}`,
        node: <Gauge label="Gauge label" value={value} tone={tone} unit="units" />,
      })),
    ),
    {
      component: 'Ticker',
      state: 'empty',
      node: <Ticker label="Ticker, empty" items={[]} />,
      wide: true,
    },
    {
      component: 'Ticker',
      state: 'single',
      node: <Ticker label="Ticker, one item" items={[{ id: 'a', text: 'One message' }]} />,
      wide: true,
    },
    {
      component: 'Ticker',
      state: 'scrolling',
      node: (
        <Ticker
          label="Ticker, scrolling"
          items={TONES.map((tone) => ({ id: tone, text: `A ${tone} message`, tone }))}
        />
      ),
      wide: true,
    },
    ...TONES.map((tone) => ({
      component: 'Toast',
      state: tone,
      node: (
        <ToastRegion>
          <Toast tone={tone} title="Toast title">
            Toast message
          </Toast>
        </ToastRegion>
      ),
    })),
    {
      component: 'Toast',
      state: 'untitled',
      node: (
        <ToastRegion>
          <Toast>A message with no title</Toast>
        </ToastRegion>
      ),
    },
    {
      component: 'Toast',
      state: 'dismissible',
      node: (
        <ToastRegion>
          <Toast tone="info" title="Toast title" onDismiss={noop}>
            Toast message
          </Toast>
        </ToastRegion>
      ),
    },
    {
      component: 'Mascot',
      state: 'panic',
      node: (
        <div className="np-gallery__elf">
          <Mascot label="A mascot, standing still in a panic" />
        </div>
      ),
    },
    {
      component: 'Mascot',
      state: 'panic running',
      node: (
        <div className="np-gallery__elf">
          <Mascot running label="A mascot, running in a panic" />
        </div>
      ),
    },
    {
      component: 'Mascot',
      state: 'mini',
      node: (
        <div className="np-gallery__elf np-gallery__elf--mini">
          <Mascot variant="mini" running />
        </div>
      ),
    },
  ];
}

/** The dev-only `/kit` page: the kit's own components, each in every state, under the real theme. */
export function KitGallery() {
  const entries = galleryEntries();
  const components = [...new Set(entries.map((e) => e.component))];
  return (
    <KitTheme>
      <main className="np-gallery" data-kit="gallery">
        <h1>UI kit</h1>
        <p className="np-gallery__note">
          Every component in every state. Hover and focus are live: point at a button or tab to it.
          Turn on reduced motion in your system settings to see the ticker stand still.
        </p>
        {components.map((component) => (
          <section
            key={component}
            className="np-gallery__section"
            aria-labelledby={`kit-${component}`}
          >
            <h2 id={`kit-${component}`}>{component}</h2>
            <div className="np-gallery__row">
              {entries
                .filter((e) => e.component === component)
                .map((e) => (
                  <figure
                    key={e.state}
                    className={
                      e.wide === true ? 'np-gallery__state np-gallery__wide' : 'np-gallery__state'
                    }
                    data-kit-component={component}
                    data-kit-state={e.state}
                  >
                    {e.node}
                    <figcaption>{e.state}</figcaption>
                  </figure>
                ))}
            </div>
          </section>
        ))}
      </main>
    </KitTheme>
  );
}
