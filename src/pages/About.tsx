import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { MainLayout } from "@/components/layout/MainLayout";
import { MapPin, Car, KeyRound, Wallet, Users, ArrowRight } from "lucide-react";

const About = () => (
  <MainLayout>
    <section className="py-16 md:py-24 bg-gradient-to-br from-primary/5 via-background to-accent/5">
      <div className="container max-w-4xl text-center">
        <h1 className="text-3xl sm:text-5xl font-bold mb-5">About TheParkingSpace</h1>
        <p className="text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto">
          TheParkingSpace (also known as The Parking Space) helps drivers in Hyderabad discover parking and connect with people who have private parking spaces to share.
          Our goal is to make finding a place to park simpler and help unused parking spaces become useful.
        </p>
      </div>
    </section>

    <section className="py-14 md:py-20">
      <div className="container max-w-5xl">
        <div className="grid sm:grid-cols-2 gap-5">
          <Card>
            <CardContent className="p-6">
              <MapPin className="h-8 w-8 text-primary mb-4" />
              <h2 className="text-xl font-semibold mb-2">Discover public parking</h2>
              <p className="text-sm text-muted-foreground">
                Explore public parking information on the map and open directions to the location.
                Public parking listings are for information and directions; they are not booked or paid for through TheParkingSpace.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <Car className="h-8 w-8 text-primary mb-4" />
              <h2 className="text-xl font-semibold mb-2">Find a private monthly space</h2>
              <p className="text-sm text-muted-foreground">
                Browse private spaces that offer monthly passes, review the details and send a request to the Space Provider.
                A request is not confirmed until the Space Provider accepts it.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <Users className="h-8 w-8 text-primary mb-4" />
              <h2 className="text-xl font-semibold mb-2">One account, two ways to participate</h2>
              <p className="text-sm text-muted-foreground">
                Use your account to look for parking or list an eligible private parking space as a Space Provider.
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <Wallet className="h-8 w-8 text-primary mb-4" />
              <h2 className="text-xl font-semibold mb-2">Pay the Space Provider directly</h2>
              <p className="text-sm text-muted-foreground">
                For monthly passes, payment is arranged directly with the Space Provider at the location, such as by cash or UPI.
                TheParkingSpace does not currently collect the monthly pass payment in the app.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </section>

    <section className="py-14 bg-muted/30">
      <div className="container max-w-3xl text-center">
        <KeyRound className="h-9 w-9 text-primary mx-auto mb-4" />
        <h2 className="text-2xl sm:text-3xl font-bold mb-3">A clear monthly-pass process</h2>
        <p className="text-muted-foreground mb-7">
          After a Space Provider accepts a request, the Space Seeker receives a four-digit arrival code.
          On the first day, the Space Provider verifies the code to start the 30-day pass.
        </p>
        <Button asChild size="lg">
          <Link to="/how-it-works">See how it works <ArrowRight className="ml-2 h-4 w-4" /></Link>
        </Button>
      </div>
    </section>
  </MainLayout>
);

export default About;
