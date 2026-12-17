import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { channelOf, contactFor, type Contact } from '../../src/data/contacts';
import { ChannelNote, toLine } from '../../src/ui/PinkSheet';

// Invented, clearly fake institution on a reserved-looking domain: never shipped, only for rendering.
const base = { code: '000013', name: 'Example', label: 'Complaints', sourceUrl: 'https://www.examplebank.ng/contact', checked: '2026-12-10' };
const email: Contact = { ...base, email: 'complaints@examplebank.ng' };
const form: Contact = { ...base, formUrl: 'https://www.examplebank.ng/complaints/form' };
const both: Contact = { ...email, formUrl: form.formUrl! };
const inApp: Contact = { ...base, inApp: true };

const render = (contact: Contact | undefined, sample = false) =>
  renderToStaticMarkup(createElement(ChannelNote, { contact, name: 'Example Bank', text: 'complaint text', sample }));

describe('complaint channels', () => {
  it('prefers email, then form, then in-app', () => {
    expect(channelOf(undefined)).toBe('none');
    expect(channelOf(email)).toBe('email');
    expect(channelOf(both)).toBe('email');
    expect(channelOf(form)).toBe('form');
    expect(channelOf(inApp)).toBe('in-app');
    expect(channelOf({ ...base })).toBe('none');
  });

  it('finds a contact by code, and nothing for an unknown or missing code', () => {
    expect(contactFor('000013', [form])).toBe(form);
    expect(contactFor('000014', [form])).toBeUndefined();
    expect(contactFor(undefined, [form])).toBeUndefined();
  });

  it('names where the complaint goes on the To: line', () => {
    expect(toLine('form', 'Example Bank')).toBe("Example Bank's complaint form");
    expect(toLine('in-app', 'Example Bank')).toBe('Example Bank, in its app');
    expect(toLine('none', 'Example Bank')).toBe('Example Bank, through its app or website');
  });

  it('a form: a button to the form, opened safely, with the source and check date', () => {
    const html = render(form);
    expect(html).toContain('href="https://www.examplebank.ng/complaints/form"');
    expect(html).toContain('rel="noreferrer noopener"');
    expect(html).toContain('class="btn primary"');
    expect(html).toContain('Copy, then open Example Bank&#x27;s form');
    expect(html).toContain('Complaint form from <a href="https://www.examplebank.ng/contact"');
    expect(html).toContain('checked 2026-12-10');
  });

  it('email and form: the address leads, and the form is offered as a second button', () => {
    const html = render(both);
    expect(html).toContain('Address from <a href="https://www.examplebank.ng/contact"');
    expect(html).toContain('class="btn" href="https://www.examplebank.ng/complaints/form"');
  });

  it('in-app only: says so, with the source, and no link to a form', () => {
    const html = render(inApp);
    expect(html).toContain('Example Bank takes complaints in its app, according to');
    expect(html).toContain('checked 2026-12-10');
    expect(html).not.toContain('Copy, then open');
  });

  it('no verified channel: no link at all, and says we will not guess one', () => {
    const html = render(undefined);
    expect(html).toContain('we will not guess one');
    expect(html).not.toContain('href=');
  });
});
