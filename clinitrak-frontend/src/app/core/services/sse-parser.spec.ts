import { SseParser } from './sse-parser';

describe('SseParser', () => {
  it('décode un événement terminé par une ligne vide', () => {
    expect(new SseParser().push('data: {"a":1}\n\n')).toEqual([{ event: 'message', data: '{"a":1}' }]);
  });

  it('recolle un événement coupé en plusieurs morceaux', () => {
    const p = new SseParser();
    expect(p.push('event: notif\nda')).toEqual([]);
    expect(p.push('ta: un\ndata: deux\n')).toEqual([]);
    expect(p.push('\n')).toEqual([{ event: 'notif', data: 'un\ndeux' }]);
  });

  it('ignore les commentaires (battements) et gère \\r\\n', () => {
    expect(new SseParser().push(': ping\r\n\r\ndata: x\r\n\r\n')).toEqual([{ event: 'message', data: 'x' }]);
  });

  it('plusieurs événements dans un même morceau', () => {
    expect(new SseParser().push('data: 1\n\ndata: 2\n\n').map(e => e.data)).toEqual(['1', '2']);
  });
});
