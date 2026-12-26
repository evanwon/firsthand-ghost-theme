// Ghost's Admin API, as the site's owner. Fixtures and tests use it to make content and change settings.
import {readFile} from 'node:fs/promises';
import {basename, extname} from 'node:path';
import theme from '../../theme/package.json' with {type: 'json'};

const TYPES = {'.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp'};
// The widths of pictures on a page: the theme's, and Ghost's own for those in an article.
const SIZES = [...Object.values(theme.config.image_sizes).map(({width}) => width), 600, 1000, 1600, 2400];

/**
 * Signs in at `url` with {email, password}. A Ghost that has no owner yet gets one with these
 * credentials, and has the firsthand theme activated.
 */
export async function connect(url, {email, password, name = 'Evan Firsthand'}) {
  let cookie = '';

  async function request(method, path, body) {
    const upload = body instanceof FormData;
    const response = await fetch(`${url}/ghost/api/admin/${path}`, {
      method,
      // Ghost refuses a signed-in request that doesn't say which page it came from.
      headers: {Origin: new URL(url).origin, Cookie: cookie, ...(body && !upload && {'Content-Type': 'application/json'})},
      body: upload ? body : body && JSON.stringify(body),
      signal: AbortSignal.timeout(60_000)
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`${method} ${path} answered ${response.status}: ${text.slice(0, 1000)}`);
    cookie = response.headers.getSetCookie().map(value => value.split(';')[0]).join('; ') || cookie;
    return text.startsWith('{') ? JSON.parse(text) : text;
  }

  const {setup} = await request('GET', 'authentication/setup/');
  if (!setup[0].status) {
    await request('POST', 'authentication/setup/', {setup: [{name, email, password, blogTitle: name}]});
  }
  await request('POST', 'session/', {username: email, password});
  if (!setup[0].status) await request('PUT', 'themes/firsthand/activate/');

  const create = async (type, data) => {
    const [made] = (await request('POST', `${type}/`, {[type]: [data]}))[type];
    return made;
  };
  const content = async (type, data) => {
    const {id, slug, url: address} = await create(type, data);
    return {id, slug, url: address};
  };

  return {
    request,

    /** Takes away the welcome post, page and topic that a new Ghost comes with. */
    async empty() {
      for (const type of ['posts', 'pages', 'tags']) {
        const {[type]: items} = await request('GET', `${type}/?limit=all`);
        for (const {id} of items) await request('DELETE', `${type}/${id}/`);
      }
    },

    /** Site settings by key, such as {title, accent_color, navigation}. */
    async settings(values) {
      await request('PUT', 'settings/', {settings: Object.entries(values).map(([key, value]) => (
        {key, value: value && typeof value === 'object' ? JSON.stringify(value) : value}
      ))});
    },

    /** The theme's own settings by key, such as {color_scheme: 'Dark'}. */
    async themeSettings(values) {
      const {custom_theme_settings: current} = await request('GET', 'custom_theme_settings/');
      const unknown = Object.keys(values).filter(key => !current.some(setting => setting.key === key));
      if (unknown.length) throw new Error(`The theme has no setting ${unknown.join(', ')}`);
      await request('PUT', 'custom_theme_settings/', {custom_theme_settings: current.map(setting => (
        setting.key in values ? {...setting, value: values[setting.key]} : setting
      ))});
    },

    /** The owner's profile: name, slug, bio, profile_image and so on. */
    async owner(values) {
      const {users: [user]} = await request('GET', 'users/me/');
      await request('PUT', `users/${user.id}/`, {users: [{...values, updated_at: user.updated_at}]});
    },

    /**
     * Another author, from {name, slug, bio, profile_image}. Ghost otherwise adds people only by an invitation they
     * answer, so this is an import with one person in it. Returns {id}, for a post's `authors`.
     */
    async author(data) {
      const id = 'a'.repeat(24);
      const form = new FormData();
      form.set('importfile', new Blob([JSON.stringify({db: [{meta: {version: '6.85.0'}, data: {
        users: [{id, email: `${data.slug}@example.com`, ...data}], roles: [], roles_users: []
      }}]})], {type: 'application/json'}), 'author.json');
      await request('POST', 'db/', form);
      // Ghost answers before it has finished.
      for (let tries = 0; tries < 50; tries++) {
        const {users: [user]} = await request('GET', `users/?filter=slug:${data.slug}`);
        if (user) return {id: user.id};
        await new Promise(done => setTimeout(done, 100));
      }
      throw new Error(`Ghost didn't add the author ${data.name}`);
    },

    post: data => content('posts', data),
    page: data => content('pages', data),
    /** {name, slug, description, feature_image}. A post gets it by name. */
    tag: data => content('tags', data),

    /** {title, url, description}. The first one turns recommendations on. Newest first, as in Ghost. */
    async recommendation(data) {
      const {id} = await create('recommendations', data);
      return {id};
    },

    /**
     * {email, name}, and `paid: true` for a member with access to paid posts. Without Stripe, that
     * is a complimentary ("comped") member. Ghost only takes the tier when it creates the member:
     * adding one to an existing member does nothing, silently, while Stripe isn't connected.
     */
    async member({paid, ...data}) {
      if (paid) {
        const {tiers} = await request('GET', 'tiers/?filter=type:paid');
        data.tiers = [{id: tiers[0].id}];
      }
      const {id} = await create('members', data);
      return {id};
    },

    /** An address that signs a browser in as that member. */
    async signInUrl(memberId) {
      const {member_signin_urls: [{url: address}]} = await request('GET', `members/${memberId}/signin_urls/`);
      return address;
    },

    /** What a member writes under a post: {post_id, html}, and `parent_id` for an answer to a comment. Returns {id}. */
    async comment(memberId, data) {
      const signIn = await fetch(await this.signInUrl(memberId), {redirect: 'manual'});
      const member = signIn.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
      const response = await fetch(`${url}/members/api/comments/`, {
        method: 'POST',
        headers: {Cookie: member, 'Content-Type': 'application/json'},
        body: JSON.stringify({comments: [data]})
      });
      if (!response.ok) throw new Error(`The comment answered ${response.status}: ${await response.text()}`);
      const {comments: [{id}]} = await response.json();
      return {id};
    },

    /** Uploads a picture and returns its address. */
    async image(filePath) {
      const form = new FormData();
      form.set('file', new Blob([await readFile(filePath)], {type: TYPES[extname(filePath)]}), basename(filePath));
      form.set('ref', basename(filePath));
      const {images: [{url: address}]} = await request('POST', 'images/upload/', form);
      // Ghost makes each size of a picture when it is first asked for. While it writes one, others who ask get an empty file.
      for (const size of SIZES) await fetch(address.replace('/images/', `/images/size/w${size}/`), {method: 'HEAD'});
      return address;
    },

    /** Uploads a File, such as a sound, a video or a PDF, and returns its address. */
    async file(file) {
      const kind = /^(audio|video)\//.test(file.type) ? 'media' : 'files';
      const form = new FormData();
      form.set('file', file);
      const {[kind]: [{url: address}]} = await request('POST', `${kind}/upload/`, form);
      return address;
    }
  };
}
