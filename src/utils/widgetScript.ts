import source from '../widget/shift-widget.js?raw'
import { calendarPath } from './calendarLink'
import { WIDGET_FORMAT, WIDGET_SCRIPT_VERSION } from './widgetFeed'

/** Scriptable runs the roster widget on iPhone; free on the App Store */
export const SCRIPTABLE_APP_STORE = 'https://apps.apple.com/th/app/scriptable/id1405459188'
/** Opens Scriptable on a new, empty script */
export const SCRIPTABLE_NEW_SCRIPT = 'scriptable:///add'

/** iPhone or iPad (an iPad asks for the desktop site, so it looks like a Mac with a touch screen) */
export const ON_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent)
  || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

export const widgetFeedUrl = (origin: string, token: string) => `${origin}${calendarPath(token)}&format=${WIDGET_FORMAT}`

/** The widget script with this member's secret link in it, to paste into Scriptable */
export const widgetScript = (origin: string, token: string) =>
  source
    .replace(`'__FEED_URL__'`, JSON.stringify(widgetFeedUrl(origin, token)))
    .replace(`'__SCRIPT_VERSION__'`, `'${WIDGET_SCRIPT_VERSION}'`)
