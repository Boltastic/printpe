import {config, local} from "../../../config";
export function GET(){
 if(!local && !(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_APPLICATION_CREDENTIALS))return Response.json({error:"Hosted registration awaits Firebase activation. For a local test, run Start PrintPe.cmd."},{status:503});
 return Response.json({apiKey:config.apiKey},{headers:{"Cache-Control":"no-store"}});
}
