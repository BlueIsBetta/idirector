// Sign-in links sent for the earlier Studio come back to the main address with a code behind the #. They belong to studio.html.
if (/access_token=|refresh_token=|error_description=|type=(?:recovery|magiclink|signup|invite)/.test(location.hash)) location.replace('/studio.html' + location.search + location.hash);
