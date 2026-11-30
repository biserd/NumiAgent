export default {
  fetch(request) {
    const url = new URL(request.url)
    if (url.hostname !== 'www.numiagent.com' && url.origin !== 'http://numiagent.com') {
      return new Response('Unrecognized origin', {status:421})
    }
    url.protocol = 'https:'
    url.host = 'numiagent.com'
    return Response.redirect(url, 308)
  }
}

